/**
 * As provisões da carteira contra as da carteira anterior da mesma subclasse (pacote
 * taxas-provisoes-extrato, regra 11 e armadilha 5). Pura: só compara, nunca deduz pagamento. A
 * provisão que sumiu aparece como "saiu"; ela pode ser um pagamento, uma baixa ou só o fim de um
 * vencimento, e o arquivo não diz qual, então a tela mostra a diferença sem nomear a causa.
 *
 * O código tem outro significado em cada administrador e não há tabela de categoria: por isso o
 * agrupamento é pelo código e pelo sentido, e o nome de quem lê é o apelido que o analista deu ao
 * código dentro do fundo.
 */

export const PROVISION_COMPARISON_VERSION = '1.0.0';

/** A tolerância é absoluta, como na comparação de ativos (pacote, regra 4). */
const TOLERANCE = 0.000001;

export interface ProvisionInput {
  code: string | null;
  /** `C` (a receber) ou `D` (a pagar). */
  direction: string | null;
  date: string | null;
  value: number;
}

export type ProvisionStatus = 'entrou' | 'saiu' | 'alterado' | 'igual';

export interface ProvisionRow {
  /** Código, sentido e vencimento, com a ordem do par dentro da chave. */
  key: string;
  code: string | null;
  direction: string | null;
  date: string | null;
  /** O valor de hoje; nulo no que saiu. */
  value: number | null;
  /** O valor da anterior; nulo no que entrou, e em tudo sem carteira anterior. */
  previousValue: number | null;
  /** Hoje menos a anterior; nulo sem carteira anterior. */
  delta: number | null;
  /** A variação sobre o valor da anterior, em %; nula para o que entrou ou sem anterior. */
  deltaPct: number | null;
  /** Nula sem carteira anterior (não há com o que comparar). */
  status: ProvisionStatus | null;
}

export interface ProvisionGroupRow {
  key: string;
  code: string | null;
  direction: string | null;
  count: number;
  /** Quantas linhas a anterior tinha; nulo sem carteira anterior. */
  previousCount: number | null;
  total: number;
  previousTotal: number | null;
  delta: number | null;
  deltaPct: number | null;
  status: ProvisionStatus | null;
}

export interface DirectionTotals {
  today: number;
  previous: number | null;
  delta: number | null;
}

export interface ProvisionComparison {
  version: string;
  /** Houve carteira anterior para comparar. */
  hasPrevious: boolean;
  rows: ProvisionRow[];
  groups: ProvisionGroupRow[];
  /** Quantas linhas estão em cada situação; zeros sem carteira anterior. */
  counts: Record<ProvisionStatus, number>;
  /** O total a pagar (D) e a receber (C) de hoje e da anterior. */
  totals: { payable: DirectionTotals; receivable: DirectionTotals };
}

const groupKeyOf = (p: Pick<ProvisionInput, 'code' | 'direction'>) =>
  `${p.code ?? ''}|${p.direction ?? ''}`;
const lineKeyOf = (p: Pick<ProvisionInput, 'code' | 'direction' | 'date'>) =>
  `${groupKeyOf(p)}|${p.date ?? ''}`;

const pctOver = (delta: number, base: number): number | null =>
  base === 0 ? null : (delta / Math.abs(base)) * 100;

/** Agrupa por chave, mantendo a ordem em que as linhas vieram. */
function bucket(lines: ProvisionInput[]): Map<string, ProvisionInput[]> {
  const out = new Map<string, ProvisionInput[]>();
  for (const line of lines) {
    const key = lineKeyOf(line);
    const list = out.get(key);
    if (list) list.push(line);
    else out.set(key, [line]);
  }
  return out;
}

/**
 * Casa as linhas de hoje com as da anterior na mesma chave (código + sentido + vencimento). Mais de
 * uma linha na mesma chave casa pelo valor mais próximo, do maior para o menor, e o que sobra de
 * um lado entrou ou saiu.
 */
function pairLines(key: string, today: ProvisionInput[], before: ProvisionInput[]): ProvisionRow[] {
  const sample = today[0] ?? before[0];
  const free = [...before];
  const rows: ProvisionRow[] = [];
  for (const line of [...today].sort((a, b) => b.value - a.value)) {
    let best = -1;
    for (let i = 0; i < free.length; i += 1) {
      if (
        best === -1 ||
        Math.abs(free[i].value - line.value) < Math.abs(free[best].value - line.value)
      ) {
        best = i;
      }
    }
    const match = best === -1 ? null : free.splice(best, 1)[0];
    const delta = match ? line.value - match.value : null;
    rows.push({
      key: `${key}|${rows.length}`,
      code: sample.code,
      direction: sample.direction,
      date: sample.date,
      value: line.value,
      previousValue: match ? match.value : null,
      delta,
      deltaPct: match && delta !== null ? pctOver(delta, match.value) : null,
      status: match === null ? 'entrou' : Math.abs(delta ?? 0) > TOLERANCE ? 'alterado' : 'igual',
    });
  }
  for (const gone of free) {
    rows.push({
      key: `${key}|${rows.length}`,
      code: gone.code,
      direction: gone.direction,
      date: gone.date,
      value: null,
      previousValue: gone.value,
      delta: -gone.value,
      deltaPct: -100,
      status: 'saiu',
    });
  }
  return rows;
}

const rank = (direction: string | null) => (direction === 'D' ? 0 : direction === 'C' ? 1 : 2);

/** O módulo da grandeza do grupo: o que hoje vale, ou, no que saiu, o que valia. */
const magnitude = (g: { total: number; previousTotal: number | null }) =>
  Math.abs(g.total) || Math.abs(g.previousTotal ?? 0);

/**
 * Compara as provisões da carteira com as da anterior. `previous` nulo (a subclasse não tem carteira
 * anterior) devolve as linhas e os grupos sem situação nem variação.
 *
 * A ordem: a pagar antes de a receber e, dentro de cada sentido, o maior valor primeiro.
 */
export function compareProvisions(
  current: ProvisionInput[],
  previous: ProvisionInput[] | null,
): ProvisionComparison {
  const counts: Record<ProvisionStatus, number> = { entrou: 0, saiu: 0, alterado: 0, igual: 0 };
  const sumOf = (lines: ProvisionInput[], direction: string) =>
    lines.filter((p) => p.direction === direction).reduce((s, p) => s + p.value, 0);
  const totalsOf = (direction: string): DirectionTotals => {
    const today = sumOf(current, direction);
    const before = previous === null ? null : sumOf(previous, direction);
    return { today, previous: before, delta: before === null ? null : today - before };
  };
  const totals = { payable: totalsOf('D'), receivable: totalsOf('C') };

  if (previous === null) {
    const rows: ProvisionRow[] = [...current]
      .sort((a, b) => rank(a.direction) - rank(b.direction) || b.value - a.value)
      .map((line, index) => ({
        key: `${lineKeyOf(line)}|${index}`,
        code: line.code,
        direction: line.direction,
        date: line.date,
        value: line.value,
        previousValue: null,
        delta: null,
        deltaPct: null,
        status: null,
      }));
    const groups = new Map<string, ProvisionGroupRow>();
    for (const line of current) {
      const key = groupKeyOf(line);
      const found = groups.get(key) ?? {
        key,
        code: line.code,
        direction: line.direction,
        count: 0,
        previousCount: null,
        total: 0,
        previousTotal: null,
        delta: null,
        deltaPct: null,
        status: null,
      };
      found.count += 1;
      found.total += line.value;
      groups.set(key, found);
    }
    return {
      version: PROVISION_COMPARISON_VERSION,
      hasPrevious: false,
      rows,
      groups: [...groups.values()].sort(
        (a, b) =>
          rank(a.direction) - rank(b.direction) ||
          magnitude(b) - magnitude(a) ||
          (a.code ?? '').localeCompare(b.code ?? ''),
      ),
      counts,
      totals,
    };
  }

  const todayByKey = bucket(current);
  const beforeByKey = bucket(previous);
  const keys = new Set([...todayByKey.keys(), ...beforeByKey.keys()]);
  const rows: ProvisionRow[] = [];
  for (const key of keys) {
    rows.push(...pairLines(key, todayByKey.get(key) ?? [], beforeByKey.get(key) ?? []));
  }
  rows.sort(
    (a, b) =>
      rank(a.direction) - rank(b.direction) ||
      Math.abs(b.value ?? b.previousValue ?? 0) - Math.abs(a.value ?? a.previousValue ?? 0) ||
      (a.code ?? '').localeCompare(b.code ?? '') ||
      a.key.localeCompare(b.key),
  );
  for (const row of rows) {
    if (row.status !== null) counts[row.status] += 1;
  }

  const groups = new Map<string, ProvisionGroupRow & { moved: boolean }>();
  for (const row of rows) {
    const key = groupKeyOf(row);
    const found = groups.get(key) ?? {
      key,
      code: row.code,
      direction: row.direction,
      count: 0,
      previousCount: 0,
      total: 0,
      previousTotal: 0,
      delta: 0,
      deltaPct: null,
      status: 'igual' as ProvisionStatus,
      moved: false,
    };
    if (row.value !== null) found.count += 1;
    if (row.previousValue !== null) found.previousCount = (found.previousCount ?? 0) + 1;
    found.total += row.value ?? 0;
    found.previousTotal = (found.previousTotal ?? 0) + (row.previousValue ?? 0);
    if (row.status !== 'igual') found.moved = true;
    groups.set(key, found);
  }
  const groupRows: ProvisionGroupRow[] = [...groups.values()].map(({ moved, ...g }) => {
    const before = g.previousTotal ?? 0;
    const delta = g.total - before;
    const status: ProvisionStatus =
      g.previousCount === 0 ? 'entrou' : g.count === 0 ? 'saiu' : moved ? 'alterado' : 'igual';
    return { ...g, delta, deltaPct: g.previousCount === 0 ? null : pctOver(delta, before), status };
  });
  groupRows.sort(
    (a, b) =>
      rank(a.direction) - rank(b.direction) ||
      magnitude(b) - magnitude(a) ||
      (a.code ?? '').localeCompare(b.code ?? ''),
  );

  return {
    version: PROVISION_COMPARISON_VERSION,
    hasPrevious: true,
    rows,
    groups: groupRows,
    counts,
    totals,
  };
}
