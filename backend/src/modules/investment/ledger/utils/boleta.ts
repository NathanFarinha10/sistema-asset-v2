import type { Book, LedgerKind, LedgerLeg } from '../types/ledger.types';

import { validateEntry } from './positionEngine';

/**
 * Da boleta aos lançamentos do livro (função pura). A boleta é o que o backoffice lê no
 * documento (nota de corretagem, boletim de subscrição, extrato); o livro guarda o efeito em
 * pernas (pacote livro-e-cota-gerencial, regras 10 e 14).
 *
 * - **A quantidade muda na data da operação; o caixa, na de liquidação** (regra 10; na bolsa,
 *   D+2). Até liquidar, o valor fica em a pagar (compra) ou a receber (venda): é a provisão
 *   21 que o XML do BTG traz.
 * - Liquidação no mesmo dia vira um lançamento só, direto no caixa.
 * - **Venda baixa o custo pelo custo médio** do livro no dia. O PL não depende do custo (o ativo
 *   vale quantidade × preço); o custo serve ao resultado realizado.
 */

export type BoletaKind = 'compra' | 'venda' | 'aplicacao' | 'resgate';

export interface Boleta {
  kind: BoletaKind;
  tradeDate: string;
  settlementDate: string;
  /** Compra e venda: o instrumento do cadastro. */
  instrumentId: string | null;
  /** Compra e venda: quantidade do ativo; aplicação e resgate: cotas do fundo. Sempre positiva. */
  quantity: number;
  /** Preço unitário (do ativo, ou da cota na aplicação e no resgate). */
  unitPrice: number;
  /** Corretagem, emolumentos e taxas: somam na compra, descontam na venda. */
  costs: number;
  description: string;
}

export interface EntryDraft {
  kind: LedgerKind;
  tradeDate: string;
  settlementDate: string | null;
  description: string;
  legs: LedgerLeg[];
}

export type BoletaResult =
  | { ok: true; entries: EntryDraft[]; grossAmount: number; netAmount: number }
  | { ok: false; problems: string[] };

const round2 = (value: number) => Math.round(value * 100) / 100;

export function entriesFromBoleta(boleta: Boleta, bookOnTradeDate: Book): BoletaResult {
  const problems: string[] = [];
  if (!(boleta.quantity > 0)) problems.push('A quantidade tem de ser positiva.');
  if (!(boleta.unitPrice > 0)) problems.push('O preço tem de ser positivo.');
  if (boleta.costs < 0) problems.push('Os custos não podem ser negativos.');
  if (boleta.settlementDate < boleta.tradeDate) {
    problems.push('A liquidação não pode ser antes da operação.');
  }
  const isTrade = boleta.kind === 'compra' || boleta.kind === 'venda';
  if (isTrade && !boleta.instrumentId) problems.push('Escolha o ativo da operação.');

  const held = boleta.instrumentId ? bookOnTradeDate.holdings.get(boleta.instrumentId) : undefined;
  if (boleta.kind === 'venda' && boleta.instrumentId) {
    const available = held?.quantity ?? 0;
    if (boleta.quantity > available + 1e-9) {
      problems.push(
        `A venda de ${boleta.quantity} passa do que o livro tem na data (${available}). Lance a compra que falta ou corrija a quantidade.`,
      );
    }
  }
  if (boleta.kind === 'resgate' && boleta.quantity > bookOnTradeDate.quotas + 1e-9) {
    problems.push('O resgate passa das cotas do fundo na data.');
  }
  if (problems.length > 0) return { ok: false, problems };

  const gross = round2(boleta.quantity * boleta.unitPrice);
  const sameDay = boleta.settlementDate === boleta.tradeDate;
  const entries: EntryDraft[] = [];
  let net: number;

  if (boleta.kind === 'compra') {
    net = round2(gross + boleta.costs);
    entries.push({
      kind: 'compra',
      tradeDate: boleta.tradeDate,
      settlementDate: boleta.settlementDate,
      description: boleta.description,
      legs: [
        {
          account: 'ativo',
          instrumentId: boleta.instrumentId,
          quantity: boleta.quantity,
          amount: net,
        },
        sameDay ? { account: 'caixa', amount: -net } : { account: 'a_pagar', amount: net },
      ],
    });
    if (!sameDay) {
      entries.push({
        kind: 'liquidacao',
        tradeDate: boleta.settlementDate,
        settlementDate: boleta.settlementDate,
        description: `Liquidação: ${boleta.description}`,
        legs: [
          { account: 'a_pagar', amount: -net },
          { account: 'caixa', amount: -net },
        ],
      });
    }
  } else if (boleta.kind === 'venda') {
    net = round2(gross - boleta.costs);
    const averageCost = held && held.quantity > 0 ? held.cost / held.quantity : 0;
    const costOut = round2(averageCost * boleta.quantity);
    entries.push({
      kind: 'venda',
      tradeDate: boleta.tradeDate,
      settlementDate: boleta.settlementDate,
      description: boleta.description,
      legs: [
        {
          account: 'ativo',
          instrumentId: boleta.instrumentId,
          quantity: -boleta.quantity,
          amount: -costOut,
        },
        sameDay ? { account: 'caixa', amount: net } : { account: 'a_receber', amount: net },
      ],
    });
    if (!sameDay) {
      entries.push({
        kind: 'liquidacao',
        tradeDate: boleta.settlementDate,
        settlementDate: boleta.settlementDate,
        description: `Liquidação: ${boleta.description}`,
        legs: [
          { account: 'a_receber', amount: -net },
          { account: 'caixa', amount: net },
        ],
      });
    }
  } else {
    // Passivo: aplicação entra no caixa; resgate sai (ou fica a pagar até a liquidação).
    const sign = boleta.kind === 'aplicacao' ? 1 : -1;
    net = gross;
    entries.push({
      kind: boleta.kind,
      tradeDate: boleta.tradeDate,
      settlementDate: boleta.settlementDate,
      description: boleta.description,
      legs: [
        { account: 'cotas', quantity: sign * boleta.quantity, amount: sign * gross },
        sameDay || boleta.kind === 'aplicacao'
          ? { account: 'caixa', amount: sign * gross }
          : { account: 'a_pagar', amount: gross },
      ],
    });
    if (boleta.kind === 'resgate' && !sameDay) {
      entries.push({
        kind: 'liquidacao',
        tradeDate: boleta.settlementDate,
        settlementDate: boleta.settlementDate,
        description: `Liquidação: ${boleta.description}`,
        legs: [
          { account: 'a_pagar', amount: -gross },
          { account: 'caixa', amount: -gross },
        ],
      });
    }
  }

  const shapeProblems = entries.flatMap((entry) => validateEntry({ ...entry, reversesId: null }));
  if (shapeProblems.length > 0) return { ok: false, problems: shapeProblems };
  return { ok: true, entries, grossAmount: gross, netAmount: net };
}
