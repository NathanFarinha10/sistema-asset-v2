import type { LedgerLeg } from '../types/ledger.types';

/**
 * O saldo inicial do livro no dia de corte (ADR 0003, adendo): a única foto permitida. Cada
 * linha da carteira do corte vira uma perna de um lançamento `saldo_inicial`, marcado como
 * reconstrução. Função pura.
 *
 * O saldo só sai inteiro: linha de ativo sem instrumento casado ou sem quantidade bloqueia o
 * corte, porque abrir o livro com um buraco esconderia o ativo para sempre.
 */

/** A carteira do dia de corte, como a reconstrução a guarda. */
export interface CutoffPortfolio {
  positionDate: string;
  source: string;
  netAssets: number;
  quotaCount: number;
  receivables: number | null;
  payables: number | null;
  lines: {
    lineOrder: number;
    block: string;
    description: string;
    instrumentId: string | null;
    quantity: number | null;
    marketValue: number;
    exposure: string;
  }[];
}

export type OpeningResult =
  | { ok: true; legs: LedgerLeg[]; checkNetAssets: number; difference: number }
  | { ok: false; problems: string[] };

const TOLERANCE = 0.01;

export function openingBalanceFrom(portfolio: CutoffPortfolio): OpeningResult {
  const problems: string[] = [];
  const legs: LedgerLeg[] = [];
  let cash = 0;

  for (const line of portfolio.lines) {
    if (line.block === 'caixa') {
      cash += line.marketValue;
      continue;
    }
    if (!line.instrumentId) {
      problems.push(`Linha ${line.lineOrder} ("${line.description}") sem instrumento no cadastro.`);
      continue;
    }
    if (line.quantity === null) {
      problems.push(`Linha ${line.lineOrder} ("${line.description}") sem quantidade.`);
      continue;
    }
    legs.push({
      account: 'ativo',
      instrumentId: line.instrumentId,
      quantity: line.quantity,
      amount: line.marketValue,
    });
  }
  if (problems.length > 0) return { ok: false, problems };

  if (cash !== 0) legs.push({ account: 'caixa', amount: cash });
  if (portfolio.receivables) legs.push({ account: 'a_receber', amount: portfolio.receivables });
  if (portfolio.payables) legs.push({ account: 'a_pagar', amount: portfolio.payables });
  legs.push({ account: 'cotas', quantity: portfolio.quotaCount, amount: portfolio.netAssets });

  // O saldo tem de reproduzir o PL do corte: ativos + caixa + a receber − a pagar.
  const assets = legs.filter((l) => l.account === 'ativo').reduce((t, l) => t + l.amount, 0);
  const checkNetAssets = assets + cash + (portfolio.receivables ?? 0) - (portfolio.payables ?? 0);
  const difference = checkNetAssets - portfolio.netAssets;
  if (Math.abs(difference) > TOLERANCE) {
    return {
      ok: false,
      problems: [
        `O saldo não reproduz o PL do corte: soma R$ ${checkNetAssets.toFixed(2)} contra R$ ${portfolio.netAssets.toFixed(2)}.`,
      ],
    };
  }
  return { ok: true, legs, checkNetAssets, difference };
}
