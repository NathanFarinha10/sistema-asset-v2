import type { DailyEventKind, DailyMovementDecision } from '../services/dailyPortfolio.service';

/**
 * Os eventos de posição que o analista pode apontar na variação de quantidade de um ativo. Cada
 * tipo mexe de um jeito na rentabilidade (o vencimento encerra a posição, a bonificação cria
 * quantidade sem custo, o grupamento só refaz a escala), por isso nenhum vale pelo outro: o
 * backend confere o sentido da quantidade e o fator (mesma regra, em `positionEvents.ts` e
 * `movementDecisions.ts`).
 */
export interface EventOption {
  label: string;
  hint: string;
  /** Para onde a quantidade vai. */
  direction: 'diminui' | 'aumenta' | 'qualquer';
  /** Pede o fator (grupamento e desdobramento). */
  factor: boolean;
  /** Pede o valor recebido (vencimento e amortização). */
  amount: boolean;
}

export const EVENT_OPTIONS: Record<DailyEventKind, EventOption> = {
  vencimento: {
    label: 'Vencimento',
    hint: 'O ativo venceu e saiu da carteira.',
    direction: 'diminui',
    factor: false,
    amount: true,
  },
  amortizacao: {
    label: 'Amortização',
    hint: 'Parte do principal foi devolvida e a quantidade caiu.',
    direction: 'diminui',
    factor: false,
    amount: true,
  },
  bonificacao: {
    label: 'Bonificação',
    hint: 'Ativos recebidos sem custo.',
    direction: 'aumenta',
    factor: false,
    amount: false,
  },
  grupamento: {
    label: 'Grupamento',
    hint: 'Vários ativos viram um; o valor da posição não muda.',
    direction: 'diminui',
    factor: true,
    amount: false,
  },
  desdobramento: {
    label: 'Desdobramento',
    hint: 'Cada ativo vira vários; o valor da posição não muda.',
    direction: 'aumenta',
    factor: true,
    amount: false,
  },
  outro: {
    label: 'Outro evento',
    hint: 'Explique na nota o que aconteceu.',
    direction: 'qualquer',
    factor: false,
    amount: false,
  },
};

const ALL_KINDS = Object.keys(EVENT_OPTIONS) as DailyEventKind[];

/**
 * Os eventos que cabem na variação lida: vencimento nunca aumenta a quantidade, e assim por
 * diante. Posição que não existia antes só admite "outro" (não há o que vencer, amortizar ou
 * desdobrar), e o fator não faz sentido quando a posição zera.
 */
export function eventsFor(
  side: 'compra' | 'venda',
  before: number,
  after: number
): DailyEventKind[] {
  const wanted = side === 'compra' ? 'aumenta' : 'diminui';
  return ALL_KINDS.filter((kind) => {
    const { direction, factor } = EVENT_OPTIONS[kind];
    if (kind !== 'outro' && before === 0) return false;
    if (factor && after === 0) return false;
    return direction === 'qualquer' || direction === wanted;
  });
}

/** O fator que as quantidades lidas sugerem para o grupamento e o desdobramento (ou nada). */
export function suggestedFactor(
  kind: DailyEventKind,
  before: number,
  after: number
): number | undefined {
  if (!EVENT_OPTIONS[kind].factor || before === 0 || after === 0) return undefined;
  const ratio = kind === 'grupamento' ? before / after : after / before;
  if (!Number.isFinite(ratio) || ratio <= 1) return undefined;
  return Math.round(ratio * 1e6) / 1e6;
}

/** O que falta na decisão do analista para ela poder ser publicada (ou `null` se está completa). */
export function decisionProblem(decision: DailyMovementDecision | undefined): string | null {
  if (!decision) return 'Falta decidir.';
  if (decision.decisao === 'movimentacao') return null;
  if (!decision.evento) return 'Escolha qual foi o evento.';
  const option = EVENT_OPTIONS[decision.evento];
  if (option.factor && !(decision.fator && decision.fator > 1)) return 'Informe o fator.';
  if (decision.evento === 'outro' && !decision.nota) return 'Explique o evento na nota.';
  return null;
}
