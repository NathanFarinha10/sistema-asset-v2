import {
  amountTolerance,
  type BreakKind,
  type BreakUnit,
  type ReconciliationPolicy,
} from './policy';

/**
 * O livro da gestora contra a carteira do administrador, no mesmo dia (ADR 0003; pacote
 * reconciliacao, seção 7). Função pura. A linha casa pelo instrumento do cadastro, os lotes
 * somam antes de comparar (armadilha 1) e o que não bate é **quebra**: nenhuma operação nasce
 * daqui (regra de dado 1).
 */

export interface BookSide {
  lines: { instrumentId: string; quantity: number; price: number | null; value: number | null }[];
  cash: number;
  receivables: number;
  payables: number;
  quotas: number;
  netAssets: number;
  quotaValue: number | null;
}

export interface AdminLine {
  instrumentId: string | null;
  block: string;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  marketValue: number;
}

export interface AdminSide {
  lines: AdminLine[];
  /** Nulos quando a fonte não abre o passivo (a memória de cálculo). */
  receivables: number | null;
  payables: number | null;
  quotaCount: number;
  quotaValue: number;
  netAssets: number;
}

export interface ComputedBreak {
  kind: BreakKind;
  /** A identidade da quebra na classe. */
  key: string;
  instrumentId: string | null;
  label: string;
  unit: BreakUnit;
  book: number | null;
  administrator: number | null;
  /** Administrador menos livro. */
  difference: number | null;
  /** O tamanho em reais, quando dá para dizer. */
  financialImpact: number | null;
}

const round = (value: number, places = 2) => {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
};

/** As linhas de ativo do administrador somadas por instrumento (caixa fica de fora). */
function adminByInstrument(lines: AdminLine[]) {
  const byInstrument = new Map<
    string,
    { quantity: number; value: number; description: string; lots: number }
  >();
  const unidentified: AdminLine[] = [];
  let cash = 0;
  for (const line of lines) {
    if (line.block === 'caixa') {
      cash += line.marketValue;
      continue;
    }
    if (!line.instrumentId) {
      unidentified.push(line);
      continue;
    }
    const current = byInstrument.get(line.instrumentId) ?? {
      quantity: 0,
      value: 0,
      description: line.description,
      lots: 0,
    };
    current.quantity += line.quantity ?? 0;
    current.value += line.marketValue;
    current.lots += 1;
    byInstrument.set(line.instrumentId, current);
  }
  return { byInstrument, unidentified, cash };
}

export function reconcile(
  book: BookSide,
  administrator: AdminSide,
  policy: ReconciliationPolicy,
  /** Nome do instrumento que só o livro tem. */
  names: ReadonlyMap<string, string> = new Map(),
): ComputedBreak[] {
  const breaks: ComputedBreak[] = [];
  const admin = adminByInstrument(administrator.lines);
  const bookLines = new Map(book.lines.map((line) => [line.instrumentId, line]));

  admin.unidentified.forEach((line) => {
    breaks.push({
      kind: 'linha_sem_instrumento',
      key: `linha_sem_instrumento:${line.description}`,
      instrumentId: null,
      label: line.description,
      unit: 'valor',
      book: null,
      administrator: round(line.marketValue),
      difference: null,
      financialImpact: round(line.marketValue),
    });
  });

  for (const [instrumentId, held] of admin.byInstrument) {
    const mine = bookLines.get(instrumentId);
    const adminPrice = held.quantity !== 0 ? held.value / held.quantity : null;
    if (!mine) {
      breaks.push({
        kind: 'ativo_so_no_administrador',
        key: `posicao:${instrumentId}`,
        instrumentId,
        label: held.description,
        unit: 'quantidade',
        book: 0,
        administrator: held.quantity,
        difference: held.quantity,
        financialImpact: round(held.value),
      });
      continue;
    }
    const quantityGap = held.quantity - mine.quantity;
    const quantityFolga = Math.abs(held.quantity) * policy.quantityRelative + 1e-8;
    if (Math.abs(quantityGap) > quantityFolga) {
      breaks.push({
        kind: 'quantidade_divergente',
        key: `posicao:${instrumentId}`,
        instrumentId,
        label: held.description,
        unit: 'quantidade',
        book: mine.quantity,
        administrator: held.quantity,
        difference: quantityGap,
        financialImpact: adminPrice === null ? null : round(quantityGap * adminPrice),
      });
      continue;
    }
    // Com a quantidade batendo, o preço: o do livro é o da casa; o do administrador, o do arquivo.
    if (mine.price !== null && adminPrice !== null && adminPrice !== 0) {
      const priceGap = adminPrice - mine.price;
      if (Math.abs(priceGap) > Math.abs(adminPrice) * policy.priceRelative) {
        breaks.push({
          kind: 'preco_divergente',
          key: `preco:${instrumentId}`,
          instrumentId,
          label: held.description,
          unit: 'preco',
          book: mine.price,
          administrator: adminPrice,
          difference: priceGap,
          financialImpact: round(priceGap * held.quantity),
        });
      }
    }
  }

  for (const line of book.lines) {
    if (admin.byInstrument.has(line.instrumentId)) continue;
    if (Math.abs(line.quantity) < 1e-8) continue;
    breaks.push({
      kind: 'ativo_so_no_livro',
      key: `posicao:${line.instrumentId}`,
      instrumentId: line.instrumentId,
      label: names.get(line.instrumentId) ?? line.instrumentId,
      unit: 'quantidade',
      book: line.quantity,
      administrator: 0,
      difference: -line.quantity,
      financialImpact: line.value === null ? null : round(-line.value),
    });
  }

  const amount = (kind: BreakKind, label: string, mine: number, theirs: number | null): void => {
    if (theirs === null) return;
    const gap = theirs - mine;
    if (Math.abs(gap) <= amountTolerance(policy, theirs)) return;
    breaks.push({
      kind,
      key: kind,
      instrumentId: null,
      label,
      unit: 'valor',
      book: round(mine),
      administrator: round(theirs),
      difference: round(gap),
      financialImpact: round(gap),
    });
  };
  amount('caixa_divergente', 'Caixa', book.cash, admin.cash);
  amount('a_receber_divergente', 'A receber', book.receivables, administrator.receivables);
  amount('a_pagar_divergente', 'A pagar', book.payables, administrator.payables);

  const quotaGap = administrator.quotaCount - book.quotas;
  if (Math.abs(quotaGap) > Math.abs(administrator.quotaCount) * policy.quantityRelative + 1e-8) {
    breaks.push({
      kind: 'cotas_divergentes',
      key: 'cotas_divergentes',
      instrumentId: null,
      label: 'Cotas emitidas',
      unit: 'quantidade',
      book: book.quotas,
      administrator: administrator.quotaCount,
      difference: quotaGap,
      financialImpact: round(quotaGap * administrator.quotaValue),
    });
  }

  amount('pl_divergente', 'Patrimônio líquido', book.netAssets, administrator.netAssets);

  if (book.quotaValue !== null && administrator.quotaValue !== 0) {
    const gap = administrator.quotaValue - book.quotaValue;
    const bps = (Math.abs(gap) / Math.abs(administrator.quotaValue)) * 10_000;
    if (bps > policy.quotaBps) {
      breaks.push({
        kind: 'cota_divergente',
        key: 'cota_divergente',
        instrumentId: null,
        label: 'Cota',
        unit: 'cota',
        book: book.quotaValue,
        administrator: administrator.quotaValue,
        difference: gap,
        financialImpact: round(gap * administrator.quotaCount),
      });
    }
  }

  return breaks;
}

/**
 * A quebra que foi justificada continua justificada enquanto a diferença for a mesma: com outro
 * valor, é quebra nova.
 */
export function sameDifference(
  justified: number | null,
  current: number | null,
  unit: BreakUnit,
  policy: ReconciliationPolicy,
): boolean {
  if (justified === null || current === null) return justified === current;
  const gap = Math.abs(justified - current);
  if (unit === 'valor') return gap <= amountTolerance(policy, justified);
  if (unit === 'quantidade') return gap <= Math.abs(justified) * policy.quantityRelative + 1e-8;
  return gap <= Math.abs(justified) * policy.priceRelative;
}
