import type { AsOf } from '@shared/database/bitemporal';

import type { Book, LedgerEntry, LedgerKind, LedgerLeg, PriceQuote } from '../types/ledger.types';

/**
 * Motor de posição e cota gerencial (ADR 0008: função pura, metodologia versionada). Mudar a
 * forma de calcular é subir a versão; cada execução grava a versão que usou.
 */
export const POSITION_METHOD_VERSION = '1.0.0';

const EPSILON = 1e-9;

/* ------------------------------ validação ------------------------------ */

/** Problemas de forma de um lançamento antes de gravar (código estável, mensagem em português). */
export function validateEntry(entry: Pick<LedgerEntry, 'kind' | 'legs' | 'reversesId'>): string[] {
  const problems: string[] = [];
  const has = (account: LedgerLeg['account']) => entry.legs.some((leg) => leg.account === account);
  const assetLegs = entry.legs.filter((leg) => leg.account === 'ativo');

  if (entry.kind === 'estorno') {
    if (!entry.reversesId) problems.push('O estorno precisa dizer qual lançamento anula.');
    if (entry.legs.length > 0) problems.push('O estorno não tem pernas: ele anula as do original.');
    return problems;
  }
  if (entry.legs.length === 0) problems.push('O lançamento precisa de ao menos uma perna.');
  for (const leg of assetLegs) {
    if (!leg.instrumentId) problems.push('Perna de ativo sem instrumento.');
    if (leg.quantity === null || leg.quantity === undefined) {
      problems.push('Perna de ativo sem quantidade.');
    }
  }
  for (const leg of entry.legs) {
    if (!Number.isFinite(leg.amount)) problems.push(`Valor inválido na perna de ${leg.account}.`);
  }

  const rules: Partial<Record<LedgerKind, () => void>> = {
    compra: () => {
      if (assetLegs.length !== 1 || (assetLegs[0]?.quantity ?? 0) <= 0) {
        problems.push('A compra tem uma perna de ativo com quantidade positiva.');
      }
      if (!has('caixa') && !has('a_pagar')) problems.push('A compra sai do caixa ou vira a pagar.');
    },
    venda: () => {
      if (assetLegs.length !== 1 || (assetLegs[0]?.quantity ?? 0) >= 0) {
        problems.push('A venda tem uma perna de ativo com quantidade negativa.');
      }
      if (!has('caixa') && !has('a_receber')) {
        problems.push('A venda entra no caixa ou vira a receber.');
      }
    },
    aplicacao: () => {
      if (!has('cotas') || !has('caixa')) problems.push('A aplicação mexe em cotas e caixa.');
    },
    resgate: () => {
      if (!has('cotas') || (!has('caixa') && !has('a_pagar'))) {
        problems.push('O resgate mexe em cotas e em caixa ou a pagar.');
      }
    },
  };
  rules[entry.kind]?.();
  return problems;
}

/* ------------------------------ o livro num dia ------------------------------ */

/**
 * O livro "vigente em `validAt`, como sabíamos em `knownAt`" (ADR 0004): entram os
 * lançamentos com data de operação até o dia e registrados até o momento do conhecimento;
 * o lançamento estornado (com o estorno já conhecido) sai inteiro, na data original.
 */
export function bookAt(entries: LedgerEntry[], day: string, knownAt: AsOf['knownAt']): Book {
  const known = entries.filter((entry) => entry.recordedAt <= knownAt);
  const reversed = new Set(
    known.flatMap((entry) =>
      entry.kind === 'estorno' && entry.reversesId ? [entry.reversesId] : [],
    ),
  );
  const effective = known.filter(
    (entry) => entry.kind !== 'estorno' && !reversed.has(entry.id) && entry.tradeDate <= day,
  );

  const book: Book = {
    date: day,
    holdings: new Map(),
    cash: 0,
    receivables: 0,
    payables: 0,
    quotas: 0,
    entryCount: effective.length,
  };
  for (const entry of effective) {
    for (const leg of entry.legs) {
      switch (leg.account) {
        case 'ativo': {
          const id = leg.instrumentId ?? '';
          const current = book.holdings.get(id) ?? { quantity: 0, cost: 0 };
          current.quantity += leg.quantity ?? 0;
          current.cost += leg.amount;
          book.holdings.set(id, current);
          break;
        }
        case 'caixa':
          book.cash += leg.amount;
          break;
        case 'a_receber':
          book.receivables += leg.amount;
          break;
        case 'a_pagar':
          book.payables += leg.amount;
          break;
        case 'cotas':
          book.quotas += leg.quantity ?? 0;
          break;
      }
    }
  }
  for (const [id, holding] of book.holdings) {
    if (Math.abs(holding.quantity) < EPSILON) book.holdings.delete(id);
  }
  return book;
}

/* ------------------------------ valor e cota gerencial ------------------------------ */

export interface ValuedLine {
  instrumentId: string;
  quantity: number;
  price: number | null;
  priceSource: string | null;
  priceDate: string | null;
  /** Valor a mercado; nulo quando falta preço (a linha não some, e a cota fica incompleta). */
  marketValue: number | null;
}

export interface Valuation {
  date: string;
  lines: ValuedLine[];
  assets: number;
  cash: number;
  receivables: number;
  payables: number;
  netAssets: number;
  quotas: number;
  quotaValue: number | null;
  /** Instrumentos sem preço no dia: a cota gerencial não sai completa. */
  missingPrices: string[];
  methodVersion: string;
}

/**
 * Avalia o livro com os preços do dia. Falta de preço nunca vira zero em silêncio: a linha
 * fica sem valor, o instrumento entra em `missingPrices` e a cota não é calculada.
 */
export function valueBook(book: Book, prices: ReadonlyMap<string, PriceQuote>): Valuation {
  const lines: ValuedLine[] = [...book.holdings].map(([instrumentId, holding]) => {
    const quote = prices.get(instrumentId) ?? null;
    return {
      instrumentId,
      quantity: holding.quantity,
      price: quote?.price ?? null,
      priceSource: quote?.source ?? null,
      priceDate: quote?.date ?? null,
      marketValue: quote ? holding.quantity * quote.price : null,
    };
  });
  const missingPrices = lines
    .filter((line) => line.marketValue === null)
    .map((line) => line.instrumentId);
  const assets = lines.reduce((total, line) => total + (line.marketValue ?? 0), 0);
  const netAssets = assets + book.cash + book.receivables - book.payables;
  return {
    date: book.date,
    lines,
    assets,
    cash: book.cash,
    receivables: book.receivables,
    payables: book.payables,
    netAssets,
    quotas: book.quotas,
    quotaValue:
      missingPrices.length === 0 && Math.abs(book.quotas) > EPSILON
        ? netAssets / book.quotas
        : null,
    missingPrices,
    methodVersion: POSITION_METHOD_VERSION,
  };
}
