import type { PickerOption } from '@/shared/components/ui/SearchPicker';
import type { TimeSeriesPoint } from '@/shared/components/ui/TimeSeriesChart';
import { EMPTY_VALUE, formatNumber } from '@/shared/utils/format';

import type {
  BookPayload,
  EquityProject,
  Scenario,
  Summary,
  TrackRecordRow,
} from '../schemas/equity.schemas';

/**
 * A leitura e a edição do Real Estate Equity na tela: rótulos, formatos e a conferência do que a
 * pessoa digitou no book. A conta é da API (ADR 0008): aqui só se escolhe o que mostrar.
 */

export const PHASE_LABELS: Record<string, string> = {
  estudo: 'Em estudo',
  lancamento: 'Lançamento',
  obras: 'Em obras',
  entregue: 'Entregue',
  encerrado: 'Encerrado',
};

export const phaseLabel = (phase: string | null): string =>
  phase ? (PHASE_LABELS[phase] ?? phase) : EMPTY_VALUE;

export const SCENARIO_LABELS: Record<Scenario, string> = {
  antes: 'Sem financiamento',
  apos: 'Com financiamento',
};

export const CONSTRUCTION_BASIS_LABELS = {
  construction: 'A linha de obra',
  construction_cost: 'O custo cheio (sem as parcelas lançadas)',
} as const;

export const VALUATION_METHOD_LABELS: Record<string, string> = {
  laudo: 'Laudo de avaliação',
  dcf: 'Fluxo descontado (DCF)',
  custo: 'Custo',
  multiplo: 'Múltiplo',
  analista: 'Estimativa do analista',
};

export const MILESTONE_LABELS: Record<string, string> = {
  launch: 'Lançamento',
  construction_start: 'Início de obra',
  construction_end: 'Fim de obra',
  delivery: 'Entrega',
  other: 'Outro',
};

/** `AAAA-MM` para `MM/AAAA`; vazio é "—". */
export function formatMonth(value: string | null | undefined): string {
  const match = value ? /^(\d{4})-(\d{2})/.exec(value) : null;
  return match ? `${match[2]}/${match[1]}` : EMPTY_VALUE;
}

/** Múltiplo (MOIC, TVPI, DPI): "1,33x"; vazio é "—", nunca zero. */
export function formatMultiple(value: number | null | undefined): string {
  return value === null || value === undefined ? EMPTY_VALUE : `${formatNumber(value, 2)}x`;
}

/** Percentual já em pontos (0 a 100), como a obra executada e a fatia: "36,4%". */
export function formatPoints(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined ? EMPTY_VALUE : `${formatNumber(value, digits)}%`;
}

/** Percentual do quadro societário, com até quatro casas (0,0798%), sem zeros sobrando. */
export function formatStake(value: number | null | undefined): string {
  if (value === null || value === undefined) return EMPTY_VALUE;
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(value)}%`;
}

/** Os números de um cenário de financiamento de um resumo da projeção. */
export function scenarioOf(summary: Summary, scenario: Scenario) {
  const after = scenario === 'apos';
  return {
    result: after ? summary.resultado_apos : summary.resultado_antes,
    peak: after ? summary.capital_exigido_apos : summary.capital_exigido_antes,
    peakMonth: after ? summary.mes_do_pico_apos : summary.mes_do_pico_antes,
    breakeven: after ? summary.payback_apos : summary.payback_antes,
    irr: after ? summary.tir_apos : summary.tir_antes,
  };
}

/** Uma série mensal como pontos do gráfico (o dia 1 de cada mês). */
export function monthPoints<T extends { mes: string }>(
  rows: readonly T[],
  value: (row: T) => number
): TimeSeriesPoint[] {
  return rows.map((row) => ({ data: `${row.mes}-01`, value: value(row) }));
}

/** O track record sem projeto sem fluxo à frente: o que não tem número fica por último. */
export function hasNumbers(row: TrackRecordRow): boolean {
  return row.fonte === 'spreadsheet';
}

/* -------------------------------------- a página do empreendimento -------------------------------------- */

export const PROJECT_TABS = [
  { id: 'panorama', label: 'Panorama' },
  { id: 'carteira', label: 'Carteira' },
  { id: 'analise', label: 'Análise' },
  { id: 'resultados', label: 'Resultados' },
  { id: 'cadastro', label: 'Cadastro' },
] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number]['id'];

/**
 * As abas que o empreendimento tem. A aba sem conteúdo não aparece (arquitetura de páginas):
 * Risco e Governança não têm conteúdo ainda; Carteira só com quadro societário; Análise e
 * Resultados só com projeção.
 */
export function visibleTabs(project: EquityProject): readonly (typeof PROJECT_TABS)[number][] {
  return PROJECT_TABS.filter((tab) => {
    if (tab.id === 'carteira') return project.socios.length > 0;
    if (tab.id === 'analise' || tab.id === 'resultados') return project.projecao !== null;
    return true;
  });
}

export function parseTab(value: string | undefined, project: EquityProject): ProjectTab {
  const tabs = visibleTabs(project);
  return tabs.find((tab) => tab.id === value)?.id ?? 'panorama';
}

/* ------------------------------------------------ o book ------------------------------------------------ */

/** Uma alocação em edição: o empreendimento e a fatia como digitada. */
export interface AllocationDraft {
  project: PickerOption | null;
  /** Texto como digitado, com vírgula ou ponto. */
  stake: string;
}

export const emptyAllocation = (): AllocationDraft => ({ project: null, stake: '100' });

/** A fatia digitada: com vírgula, o ponto é de milhar; sem vírgula, o ponto é decimal. */
export function parseStake(text: string): number {
  const clean = text.trim().replace(/%$/, '').trim();
  if (clean === '') return NaN;
  return Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean);
}

export type BookDraftCheck =
  | { ok: true; payload: Required<Pick<BookPayload, 'nome' | 'alocacoes'>> & BookPayload }
  | { ok: false; message: string };

/** Confere o book antes de mandar; as regras de verdade são da API. */
export function toBookPayload(
  name: string,
  notes: string,
  rows: readonly AllocationDraft[]
): BookDraftCheck {
  if (name.trim() === '') return { ok: false, message: 'Dê um nome ao book.' };
  const allocations: { empreendimento_id: string; fatia: number }[] = [];
  const seen = new Set<string>();
  for (const [index, row] of rows.entries()) {
    if (!row.project && row.stake.trim() === '') continue;
    const label = `Empreendimento ${index + 1}`;
    if (!row.project) return { ok: false, message: `${label}: escolha o empreendimento.` };
    const stake = parseStake(row.stake);
    if (!Number.isFinite(stake) || stake <= 0 || stake > 100) {
      return { ok: false, message: `${label}: a fatia deve ficar entre 0 e 100%.` };
    }
    if (seen.has(row.project.id)) {
      return {
        ok: false,
        message: `${row.project.label} aparece duas vezes: some as fatias numa só.`,
      };
    }
    seen.add(row.project.id);
    allocations.push({ empreendimento_id: row.project.id, fatia: stake });
  }
  return {
    ok: true,
    payload: { nome: name.trim(), observacoes: notes.trim() || null, alocacoes: allocations },
  };
}
