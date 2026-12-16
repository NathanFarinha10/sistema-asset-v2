import type { ClassPosition } from './fundSummary';

/**
 * A subclasse como unidade da página do fundo e a estrutura de subclasses (pacote pagina-fundo,
 * regras 1 a 3, com as decisões de 17/11/2026). Puro: recebe as subclasses com a última carteira e
 * devolve qual subclasse a página abre e a subordinação do fundo.
 */

export interface StructureClass {
  id: string;
  name: string;
  /** `unica`, `senior`, `mezanino` ou `subordinada`, do cadastro. */
  kind: string;
  closed: boolean;
  position: ClassPosition | null;
  /** Quantas linhas de ativo a última carteira tem: é a subclasse que carrega a carteira. */
  lines: number;
}

/** A ordem de senioridade: quem recebe primeiro. A classe única conta como sênior. */
export const SENIORITY: Record<string, number> = {
  senior: 1,
  unica: 1,
  mezanino: 2,
  subordinada: 3,
};

const seniorityOf = (kind: string) => SENIORITY[kind] ?? 1;

/**
 * A subclasse que a página abre: a que **carrega a carteira** (decisão de 17/11/2026), não a de
 * maior PL. Entre as vivas com carteira: primeiro as que têm linhas de ativo, depois a carteira
 * mais recente, depois a com mais linhas, depois o maior PL. Sem nenhuma viva com carteira, a
 * primeira viva; sem viva, nenhuma.
 */
export function carrierClassId(classes: StructureClass[]): string | null {
  const live = classes.filter((c) => !c.closed);
  const withPosition = live.filter((c) => c.position !== null);
  if (withPosition.length === 0) return live[0]?.id ?? null;
  const ranked = [...withPosition].sort((a, b) => {
    const carries = Number(b.lines > 0) - Number(a.lines > 0);
    if (carries !== 0) return carries;
    const date = (b.position?.date ?? '').localeCompare(a.position?.date ?? '');
    if (date !== 0) return date;
    if (b.lines !== a.lines) return b.lines - a.lines;
    return (b.position?.netAssets ?? 0) - (a.position?.netAssets ?? 0);
  });
  return ranked[0].id;
}

export interface StructureRow {
  id: string;
  name: string;
  kind: string;
  seniority: number;
  netAssets: number;
  /** Fração do PL somado das subclasses vivas (0,5 = 50%). */
  share: number;
  quotaValue: number;
  date: string;
}

export interface ClassStructure {
  rows: StructureRow[];
  total: number;
  /** (mezanino + subordinada) ÷ PL total. */
  subordination: number;
  /** Só a subordinada ÷ PL total. */
  subordinatedOnly: number;
  /** Sênior ÷ PL total. */
  seniorRatio: number;
  /** PL total ÷ sênior; nulo sem sênior. */
  overcollateralization: number | null;
  /** O colchão em reais: mezanino + subordinada. */
  cushion: number;
  /** As subclasses estão todas na mesma data? Se não, a tela avisa. */
  sameDate: boolean;
}

/**
 * A estrutura do fundo com mais de uma subclasse viva com carteira: cada subclasse na sua última
 * carteira, ordenada pela senioridade, e os índices. Com uma subclasse só, não há estrutura.
 */
export function classStructure(classes: StructureClass[]): ClassStructure | null {
  const live = classes.filter(
    (c): c is StructureClass & { position: ClassPosition } => !c.closed && c.position !== null,
  );
  if (live.length < 2) return null;
  const total = live.reduce((sum, c) => sum + c.position.netAssets, 0);
  if (total <= 0) return null;
  const rows: StructureRow[] = live
    .map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      seniority: seniorityOf(c.kind),
      netAssets: c.position.netAssets,
      share: c.position.netAssets / total,
      quotaValue: c.position.quotaValue,
      date: c.position.date,
    }))
    .sort((a, b) => a.seniority - b.seniority || b.netAssets - a.netAssets);
  const senior = rows.filter((r) => r.seniority === 1).reduce((s, r) => s + r.netAssets, 0);
  const cushion = total - senior;
  const subordinated = rows
    .filter((r) => r.kind === 'subordinada')
    .reduce((s, r) => s + r.netAssets, 0);
  return {
    rows,
    total,
    subordination: cushion / total,
    subordinatedOnly: subordinated / total,
    seniorRatio: senior / total,
    overcollateralization: senior > 0 ? total / senior : null,
    cushion,
    sameDate: new Set(rows.map((r) => r.date)).size === 1,
  };
}
