/**
 * O demonstrativo da consolidação diária (ADR 0008: função pura, metodologia versionada).
 *
 * Em vez de uma lista de números soltos, o analista lê a carteira do dia como uma conta que
 * fecha: o balanço (do ativo ao PL e à cota), a ponte do PL (o que veio do resultado e o que veio
 * de aplicação e resgate), a variação por conta, a composição e, posição a posição, quanto da
 * variação é quantidade e quanto é preço. A tela só lê este resultado.
 *
 * A ponte tem uma identidade exata: com `c0`, `q0` a cota e as cotas de ontem e `c1`, `q1` as de
 * hoje, `PL1 − PL0 = q0·(c1 − c0) + (q1 − q0)·c1`. O primeiro termo é o **resultado do dia** (o
 * que a cota rendeu sobre as cotas que já estavam); o segundo, a **captação líquida implícita**
 * (cotas que entraram ou saíram, valorizadas à cota do dia).
 */
export const CONSOLIDATION_STATEMENT_VERSION = '1.0.0';

const EPSILON = 1e-9;
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export const BLOCK_LABELS: Record<string, string> = {
  titpublico: 'Títulos públicos',
  titprivado: 'Títulos privados',
  acoes: 'Ações',
  opcoesacoes: 'Opções',
  cotas: 'Cotas de fundos',
  imoveis: 'Imóveis',
  caixa: 'Caixa',
};

export interface StatementLine {
  /** Chave de comparação entre dois dias: o instrumento, ou o melhor identificador da linha. */
  key: string;
  name: string;
  block: string;
  instrumentId: string | null;
  /** Quantidade com o sinal da operação (vendida é negativa); nula no que não tem quantidade. */
  quantity: number | null;
  price: number | null;
  value: number;
}

export interface StatementHeader {
  netAssets: number;
  quotaValue: number | null;
  quotas: number;
  assets: number;
  receivables: number;
  payables: number;
  toIssue: number;
  toRedeem: number;
}

export interface StatementSide {
  date: string;
  header: StatementHeader;
  lines: StatementLine[];
}

/** O que o livro estima para o mesmo dia (carteira paralela); só os totais. */
export interface StatementParallel {
  netAssets: number;
  quotaValue: number | null;
  quotas: number;
  assets: number;
  cash: number;
  receivables: number;
  payables: number;
}

export interface StatementProvision {
  code: string | null;
  direction: 'C' | 'D' | null;
  date: string | null;
  value: number | null;
}

export interface StatementCheck {
  label: string;
  ok: boolean;
  severity: 'erro' | 'aviso';
  diff: number;
}

export type BalanceRowKind = 'item' | 'subtotal' | 'total' | 'check';

export interface BalanceRow {
  id: string;
  label: string;
  kind: BalanceRowKind;
  unit: 'valor' | 'cotas' | 'cota';
  previous: number | null;
  current: number;
  parallel: number | null;
  /** Atual menos anterior, quando há anterior. */
  change: number | null;
  /** Peso no PL do dia (só para valor). */
  weight: number | null;
}

export interface Bridge {
  previousNetAssets: number;
  result: number;
  netFlow: number;
  /** O que sobra entre o PL informado e `cotas × cota` (arredondamento do administrador). */
  residual: number;
  currentNetAssets: number;
  dailyReturn: number | null;
  quotaChange: number;
  quotasChange: number;
}

export interface AccountChange {
  id: string;
  label: string;
  previous: number;
  current: number;
  change: number;
}

/** `saldo`: a posição sem quantidade (o caixa) que mudou de valor. */
export type PositionSituation = 'nova' | 'encerrada' | 'quantidade' | 'preco' | 'saldo' | 'igual';

export interface PositionMovement {
  key: string;
  name: string;
  block: string;
  instrumentId: string | null;
  situation: PositionSituation;
  previousQuantity: number | null;
  previousPrice: number | null;
  previousValue: number;
  quantity: number | null;
  price: number | null;
  value: number;
  quantityEffect: number;
  priceEffect: number;
  otherEffect: number;
  change: number;
  weight: number | null;
}

export interface CompositionRow {
  block: string;
  label: string;
  value: number;
  weight: number | null;
  previousWeight: number | null;
}

export interface ProvisionSummary {
  credits: number;
  debits: number;
  count: number;
  items: StatementProvision[];
}

export interface ConsolidationStatement {
  methodVersion: string;
  date: string;
  previousDate: string | null;
  reading: string[];
  balance: BalanceRow[];
  bridge: Bridge | null;
  accounts: AccountChange[];
  composition: CompositionRow[];
  positions: PositionMovement[];
  provisions: ProvisionSummary;
}

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const signedBrl = (value: number) => `${value >= 0 ? '+' : '−'}${brl(Math.abs(value))}`;
const pct = (value: number, digits = 2) =>
  `${value >= 0 ? '+' : '−'}${(Math.abs(value) * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
const br = (iso: string) => iso.split('-').reverse().join('/');
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const priceOf = (line: StatementLine): number | null => {
  if (line.price !== null && Number.isFinite(line.price)) return line.price;
  if (line.quantity !== null && Math.abs(line.quantity) > EPSILON) {
    return Math.abs(line.value / line.quantity);
  }
  return null;
};

/** O PL pela conta: ativos + a receber − a pagar + cotas a emitir − cotas a resgatar. */
export const computedNetAssets = (header: StatementHeader) =>
  header.assets + header.receivables - header.payables + header.toIssue - header.toRedeem;

function movementOf(
  before: StatementLine | undefined,
  after: StatementLine | undefined,
  netAssets: number,
): PositionMovement {
  const line = (after ?? before) as StatementLine;
  const previousValue = before?.value ?? 0;
  const value = after?.value ?? 0;
  const change = round2(value - previousValue);
  let quantityEffect = 0;
  let priceEffect = 0;
  let situation: PositionSituation = 'igual';

  if (!before) {
    situation = 'nova';
    quantityEffect = value;
  } else if (!after) {
    situation = 'encerrada';
    quantityEffect = -previousValue;
  } else {
    const q0 = before.quantity;
    const q1 = after.quantity;
    const p0 = priceOf(before);
    const p1 = priceOf(after);
    if (q0 !== null && q1 !== null && p0 !== null && p1 !== null) {
      quantityEffect = (q1 - q0) * p0;
      priceEffect = q1 * (p1 - p0);
      const moved = Math.abs(q1 - q0) > EPSILON;
      if (moved) situation = 'quantidade';
      else if (Math.abs(change) >= 0.01) situation = 'preco';
    } else if (Math.abs(change) >= 0.01) {
      situation = 'saldo';
    }
  }
  const otherEffect = round2(change - quantityEffect - priceEffect);
  return {
    key: line.key,
    name: line.name,
    block: line.block,
    instrumentId: line.instrumentId,
    situation,
    previousQuantity: before?.quantity ?? null,
    previousPrice: before ? priceOf(before) : null,
    previousValue,
    quantity: after?.quantity ?? null,
    price: after ? priceOf(after) : null,
    value,
    quantityEffect: round2(quantityEffect),
    priceEffect: round2(priceEffect),
    otherEffect: Math.abs(otherEffect) < 0.01 ? 0 : otherEffect,
    change,
    weight: Math.abs(netAssets) > EPSILON ? value / netAssets : null,
  };
}

function blockTotals(lines: StatementLine[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const line of lines) totals.set(line.block, (totals.get(line.block) ?? 0) + line.value);
  return totals;
}

/** Monta o demonstrativo de um dia, comparado com o anterior e com a carteira paralela. */
export function buildConsolidationStatement(input: {
  current: StatementSide;
  previous: StatementSide | null;
  parallel: StatementParallel | null;
  provisions: StatementProvision[];
  checks: StatementCheck[];
}): ConsolidationStatement {
  const { current, previous, parallel } = input;
  const header = current.header;
  const nonCash = (side: StatementSide) => side.lines.filter((line) => line.block !== 'caixa');
  const cashOf = (side: StatementSide) =>
    sum(side.lines.filter((line) => line.block === 'caixa').map((line) => line.value));

  /* ------------------------------- balanço ------------------------------- */
  const currentTotals = blockTotals(current.lines);
  const previousTotals = previous ? blockTotals(previous.lines) : new Map<string, number>();
  const blocks = [...new Set([...currentTotals.keys(), ...previousTotals.keys()])]
    .filter((block) => block !== 'caixa')
    .sort((a, b) => (currentTotals.get(b) ?? 0) - (currentTotals.get(a) ?? 0));

  const weightOf = (value: number) =>
    Math.abs(header.netAssets) > EPSILON ? value / header.netAssets : null;
  const row = (
    id: string,
    label: string,
    kind: BalanceRowKind,
    values: { current: number; previous?: number | null; parallel?: number | null },
    unit: BalanceRow['unit'] = 'valor',
  ): BalanceRow => {
    const before = values.previous ?? null;
    return {
      id,
      label,
      kind,
      unit,
      previous: before,
      current: values.current,
      parallel: values.parallel ?? null,
      change: before === null ? null : values.current - before,
      weight: unit === 'valor' && kind !== 'check' ? weightOf(values.current) : null,
    };
  };

  const prev = previous?.header ?? null;
  const balance: BalanceRow[] = [
    ...blocks.map((block) =>
      row(`bloco_${block}`, BLOCK_LABELS[block] ?? block, 'item', {
        current: currentTotals.get(block) ?? 0,
        previous: previous ? (previousTotals.get(block) ?? 0) : null,
      }),
    ),
    row('caixa', 'Caixa', 'item', {
      current: cashOf(current),
      previous: previous ? cashOf(previous) : null,
      parallel: parallel?.cash ?? null,
    }),
    row('ativos', 'Total dos ativos', 'subtotal', {
      current: header.assets,
      previous: prev?.assets ?? null,
      parallel: parallel ? parallel.assets + parallel.cash : null,
    }),
    row('a_receber', 'A receber', 'item', {
      current: header.receivables,
      previous: prev?.receivables ?? null,
      parallel: parallel?.receivables ?? null,
    }),
    row('a_pagar', '(−) A pagar', 'item', {
      current: -header.payables,
      previous: prev ? -prev.payables : null,
      parallel: parallel ? -parallel.payables : null,
    }),
    row('cotas_a_emitir', '(+) Cotas a emitir', 'item', {
      current: header.toIssue,
      previous: prev?.toIssue ?? null,
    }),
    row('cotas_a_resgatar', '(−) Cotas a resgatar', 'item', {
      current: -header.toRedeem,
      previous: prev ? -prev.toRedeem : null,
    }),
    row('pl_calculado', 'PL pela conta', 'subtotal', {
      current: computedNetAssets(header),
      previous: prev ? computedNetAssets(prev) : null,
    }),
    row('pl', 'PL informado', 'total', {
      current: header.netAssets,
      previous: prev?.netAssets ?? null,
      parallel: parallel?.netAssets ?? null,
    }),
    row('pl_diferenca', 'Diferença do PL (informado − conta)', 'check', {
      current: round2(header.netAssets - computedNetAssets(header)),
      previous: prev ? round2(prev.netAssets - computedNetAssets(prev)) : null,
    }),
    row(
      'cotas',
      'Número de cotas',
      'item',
      {
        current: header.quotas,
        previous: prev?.quotas ?? null,
        parallel: parallel?.quotas ?? null,
      },
      'cotas',
    ),
    row(
      'cota_calculada',
      'Cota pela conta (PL ÷ cotas)',
      'item',
      {
        current: header.quotas > EPSILON ? header.netAssets / header.quotas : 0,
        previous: prev && prev.quotas > EPSILON ? prev.netAssets / prev.quotas : null,
      },
      'cota',
    ),
    row(
      'cota',
      'Cota informada',
      'total',
      {
        current: header.quotaValue ?? 0,
        previous: prev?.quotaValue ?? null,
        parallel: parallel?.quotaValue ?? null,
      },
      'cota',
    ),
  ];

  /* ------------------------------- ponte ------------------------------- */
  let bridge: Bridge | null = null;
  const c1 = header.quotaValue;
  if (prev && prev.quotaValue !== null && c1 !== null && prev.quotas > EPSILON) {
    const result = prev.quotas * (c1 - prev.quotaValue);
    const netFlow = (header.quotas - prev.quotas) * c1;
    bridge = {
      previousNetAssets: prev.netAssets,
      result: round2(result),
      netFlow: round2(netFlow),
      residual: round2(header.netAssets - (prev.netAssets + result + netFlow)),
      currentNetAssets: header.netAssets,
      dailyReturn: prev.quotaValue > EPSILON ? c1 / prev.quotaValue - 1 : null,
      quotaChange: c1 - prev.quotaValue,
      quotasChange: header.quotas - prev.quotas,
    };
  }

  /* --------------------------- variação por conta --------------------------- */
  const accounts: AccountChange[] = [];
  if (prev && previous) {
    const items: [string, string, number, number][] = [
      [
        'posicoes',
        'Posições (sem o caixa)',
        sum(nonCash(previous).map((line) => line.value)),
        sum(nonCash(current).map((line) => line.value)),
      ],
      ['caixa', 'Caixa', cashOf(previous), cashOf(current)],
      ['a_receber', 'A receber', prev.receivables, header.receivables],
      ['a_pagar', '(−) A pagar', -prev.payables, -header.payables],
      [
        'cotas_em_transito',
        'Cotas em trânsito (a emitir − a resgatar)',
        prev.toIssue - prev.toRedeem,
        header.toIssue - header.toRedeem,
      ],
    ];
    for (const [id, label, before, after] of items) {
      accounts.push({
        id,
        label,
        previous: round2(before),
        current: round2(after),
        change: round2(after - before),
      });
    }
    const explained = sum(accounts.map((item) => item.change));
    const total = header.netAssets - prev.netAssets;
    const unexplained = round2(total - explained);
    if (Math.abs(unexplained) >= 0.01) {
      accounts.push({
        id: 'sem_conta',
        label: 'Diferença do PL informado contra a conta',
        previous: 0,
        current: unexplained,
        change: unexplained,
      });
    }
  }

  /* ------------------------------ composição ------------------------------ */
  const previousPl = prev?.netAssets ?? 0;
  const composition: CompositionRow[] = [
    ...new Set([...currentTotals.keys(), ...previousTotals.keys()]),
  ]
    .map((block) => ({
      block,
      label: BLOCK_LABELS[block] ?? block,
      value: currentTotals.get(block) ?? 0,
      weight: weightOf(currentTotals.get(block) ?? 0),
      previousWeight:
        previous && Math.abs(previousPl) > EPSILON
          ? (previousTotals.get(block) ?? 0) / previousPl
          : null,
    }))
    .sort((a, b) => b.value - a.value);

  /* ------------------------------- posições ------------------------------- */
  const before = new Map((previous?.lines ?? []).map((line) => [line.key, line]));
  const after = new Map(current.lines.map((line) => [line.key, line]));
  const keys = [...new Set([...before.keys(), ...after.keys()])];
  const positions = keys
    .map((key) => movementOf(before.get(key), after.get(key), header.netAssets))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || b.value - a.value);

  /* ------------------------------- provisões ------------------------------- */
  const provisionItems = [...input.provisions].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
  const provisions: ProvisionSummary = {
    credits: round2(
      sum(input.provisions.filter((p) => p.direction === 'C').map((p) => p.value ?? 0)),
    ),
    debits: round2(
      sum(input.provisions.filter((p) => p.direction === 'D').map((p) => p.value ?? 0)),
    ),
    count: input.provisions.length,
    items: provisionItems.slice(0, 40),
  };

  /* -------------------------------- leitura -------------------------------- */
  const reading: string[] = [];
  if (previous && prev && bridge) {
    const variation = header.netAssets - prev.netAssets;
    reading.push(
      `O PL passou de ${brl(prev.netAssets)} (${br(previous.date)}) para ${brl(header.netAssets)}: ${signedBrl(variation)}${
        Math.abs(prev.netAssets) > EPSILON ? ` (${pct(variation / prev.netAssets)})` : ''
      }.`,
    );
    reading.push(
      bridge.dailyReturn === null
        ? 'A cota do dia não pôde ser comparada com a anterior.'
        : `A cota variou ${pct(bridge.dailyReturn, 4)} e rendeu ${signedBrl(bridge.result)} sobre as cotas que já existiam.`,
    );
    reading.push(
      Math.abs(bridge.quotasChange) <= EPSILON
        ? 'O número de cotas não mudou: não houve aplicação nem resgate.'
        : `O número de cotas ${bridge.quotasChange > 0 ? 'subiu' : 'caiu'} ${Math.abs(bridge.quotasChange).toLocaleString('pt-BR', { maximumFractionDigits: 6 })}: captação líquida implícita de ${signedBrl(bridge.netFlow)}.`,
    );
    const created = positions.filter((p) => p.situation === 'nova').length;
    const closed = positions.filter((p) => p.situation === 'encerrada').length;
    const quantity = positions.filter((p) => p.situation === 'quantidade').length;
    const priced = positions.filter((p) => p.situation === 'preco').length;
    reading.push(
      `Posições: ${created} nova(s), ${closed} encerrada(s), ${quantity} com quantidade alterada e ${priced} só com variação de preço.`,
    );
    const biggest = positions.find((p) => p.situation !== 'igual');
    if (biggest) {
      reading.push(
        `A maior variação é de ${biggest.name}: ${signedBrl(biggest.change)} (${
          biggest.situation === 'nova'
            ? 'posição nova'
            : biggest.situation === 'encerrada'
              ? 'posição encerrada'
              : biggest.situation === 'quantidade'
                ? 'mudança de quantidade'
                : biggest.situation === 'saldo'
                  ? 'variação de saldo'
                  : 'efeito de preço'
        }).`,
      );
    }
    const cash = accounts.find((item) => item.id === 'caixa');
    if (cash && Math.abs(cash.change) >= 0.01) {
      reading.push(`O caixa foi de ${brl(cash.previous)} para ${brl(cash.current)}.`);
    }
  } else {
    reading.push(
      'Não há carteira publicada anterior: o demonstrativo mostra só a composição do dia, sem variação.',
    );
  }
  if (parallel) {
    const diff = header.netAssets - parallel.netAssets;
    reading.push(
      `A carteira paralela (livro) estima PL de ${brl(parallel.netAssets)}: ${
        Math.abs(diff) < 0.01
          ? 'igual ao informado'
          : `${signedBrl(diff)} de diferença contra o informado`
      }.`,
    );
  }
  for (const check of input.checks) {
    if (!check.ok) {
      reading.push(
        `${check.severity === 'erro' ? 'Atenção' : 'Aviso'}: ${check.label} não fecha (diferença de ${brl(check.diff)}).`,
      );
    }
  }

  return {
    methodVersion: CONSOLIDATION_STATEMENT_VERSION,
    date: current.date,
    previousDate: previous?.date ?? null,
    reading,
    balance,
    bridge,
    accounts,
    composition,
    positions,
    provisions,
  };
}
