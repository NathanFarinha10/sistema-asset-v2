import {
  POSITION_EVENT_DIRECTION,
  POSITION_EVENT_LABELS,
  POSITION_EVENT_NEEDS_FACTOR,
  type PositionEventKind,
} from '@shared/domain/positionEvents';
import { AppError } from '@shared/errors';

import type { MovementDecision } from '../schemas/dailyPortfolioSchemas';
import type { PublishedMovement, PublishedPositionEvent } from '../types/movement.types';

import type { MovementSuggestion } from './movementSuggestions';

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** A boleta registrada, como a decisão precisa dela. */
export interface DecidableBoleta {
  id: string;
  kind: 'compra' | 'venda';
  instrumentId: string;
  unitPrice: number;
}

export interface DecisionSummary {
  key: string;
  decision: MovementDecision['decisao'];
  boletaId: string | null;
  registerBoleta: boolean;
  note: string | null;
  /** Só no evento: qual foi e os detalhes que o analista deu. */
  event: PositionEventKind | null;
  factor: number | null;
  amount: number | null;
}

function refuse(message: string, code: string): never {
  throw new AppError(message, 422, { code });
}

/** Quanto a quantidade lida pode destoar da que o fator manda (cotas fracionadas são arredondadas). */
const FACTOR_TOLERANCE = 0.01;

/**
 * Confere o evento que o analista escolheu contra o que o XML mostra. Cada tipo diz para onde a
 * quantidade vai (vencimento e amortização reduzem; bonificação e desdobramento aumentam), e o
 * grupamento e o desdobramento só valem com um fator que bata com a quantidade lida. Assim um
 * vencimento nunca passa por grupamento, nem o contrário.
 */
export function resolvePositionEvent(
  suggestion: MovementSuggestion,
  decision: MovementDecision,
): { kind: PositionEventKind; factor: number | null; amount: number | null; note: string | null } {
  const kind = decision.evento;
  if (!kind) refuse('Escolha qual foi o evento.', 'EVENTO_NAO_ESCOLHIDO');
  const label = POSITION_EVENT_LABELS[kind].toLowerCase();
  const direction = POSITION_EVENT_DIRECTION[kind];
  const decreased = suggestion.side === 'venda';
  if (direction === 'diminui' && !decreased) {
    refuse(
      `"${suggestion.name}": ${label} reduz a quantidade, mas o XML mostra aumento.`,
      'EVENTO_INCOMPATIVEL',
    );
  }
  if (direction === 'aumenta' && decreased) {
    refuse(
      `"${suggestion.name}": ${label} aumenta a quantidade, mas o XML mostra redução.`,
      'EVENTO_INCOMPATIVEL',
    );
  }
  if (kind === 'outro') {
    if (!decision.nota) {
      refuse(`Explique o evento de "${suggestion.name}" na nota.`, 'EVENTO_SEM_NOTA');
    }
  } else if (suggestion.previousQuantity === 0) {
    refuse(
      `"${suggestion.name}" não estava na carteira anterior: não há ${label} a registrar.`,
      'EVENTO_SEM_POSICAO',
    );
  }
  let factor: number | null = null;
  if (POSITION_EVENT_NEEDS_FACTOR.includes(kind)) {
    factor = decision.fator ?? null;
    if (factor === null || factor <= 1) {
      refuse(
        `Informe o fator do ${label} de "${suggestion.name}" (maior que 1).`,
        'FATOR_OBRIGATORIO',
      );
    }
    const expected =
      kind === 'grupamento'
        ? suggestion.previousQuantity / factor
        : suggestion.previousQuantity * factor;
    const tolerance = Math.max(1, Math.abs(expected) * FACTOR_TOLERANCE);
    if (Math.abs(expected - suggestion.quantity) > tolerance) {
      refuse(
        `O fator informado não bate com a quantidade lida em "${suggestion.name}": com ele, a quantidade seria cerca de ${Math.round(expected * 1e6) / 1e6}, e o XML traz ${suggestion.quantity}.`,
        'FATOR_INCOERENTE',
      );
    }
  }
  const amount = kind === 'vencimento' || kind === 'amortizacao' ? (decision.valor ?? null) : null;
  return { kind, factor, amount, note: decision.nota ?? null };
}

/**
 * Transforma as decisões do analista nas movimentações e nos eventos a gravar. Toda sugestão
 * precisa de uma decisão (movimentação ou evento): publicar sem decidir é recusado, para que nada
 * que o XML sugeriu passe em silêncio. A boleta escolhida tem de ser do mesmo ativo e sentido e
 * só cumpre uma movimentação.
 */
export function resolveMovementDecisions(input: {
  suggestions: readonly MovementSuggestion[];
  decisions: readonly MovementDecision[];
  boletas: readonly DecidableBoleta[];
  previousPositionId: string | null;
  /** A data da carteira, no texto da boleta registrada (dd/mm/aaaa). */
  dateLabel: string;
}): {
  movements: PublishedMovement[];
  events: PublishedPositionEvent[];
  summary: DecisionSummary[];
} {
  const byKey = new Map<string, MovementDecision>();
  for (const decision of input.decisions) {
    if (byKey.has(decision.chave)) {
      refuse('Há mais de uma decisão para a mesma movimentação.', 'DECISAO_REPETIDA');
    }
    byKey.set(decision.chave, decision);
  }
  const usedBoletas = new Set<string>();
  const movements: PublishedMovement[] = [];
  const events: PublishedPositionEvent[] = [];
  const summary: DecisionSummary[] = [];

  for (const suggestion of input.suggestions) {
    const decision = byKey.get(suggestion.key);
    if (!decision) {
      refuse(
        `Decida a movimentação sugerida de "${suggestion.name}": é compra ou venda, ou um evento?`,
        'MOVIMENTACAO_SEM_DECISAO',
      );
    }
    const summaryItem: DecisionSummary = {
      key: suggestion.key,
      decision: decision.decisao,
      boletaId: decision.decisao === 'movimentacao' ? (decision.boleta_id ?? null) : null,
      registerBoleta:
        decision.decisao === 'movimentacao' && !decision.boleta_id && !!decision.registrar_boleta,
      note: decision.nota ?? null,
      event: null,
      factor: null,
      amount: null,
    };
    summary.push(summaryItem);
    if (decision.decisao === 'evento') {
      const detail = resolvePositionEvent(suggestion, decision);
      Object.assign(summaryItem, {
        event: detail.kind,
        factor: detail.factor,
        amount: detail.amount,
      });
      events.push({
        kind: detail.kind,
        instrumentId: suggestion.instrumentId,
        assetLabel: suggestion.name,
        quantityBefore: suggestion.previousQuantity,
        quantityAfter: suggestion.quantity,
        factor: detail.factor,
        amount: detail.amount,
        note: detail.note,
        suggestion: {
          chave: suggestion.key,
          situacao: suggestion.situation,
          quantidade_anterior: suggestion.previousQuantity,
          quantidade: suggestion.quantity,
          preco_referencia: suggestion.price,
        },
        previousPositionId: input.previousPositionId,
      });
      continue;
    }

    let boleta: DecidableBoleta | null = null;
    if (decision.boleta_id) {
      boleta = input.boletas.find((item) => item.id === decision.boleta_id) ?? null;
      if (
        !boleta ||
        boleta.instrumentId !== suggestion.instrumentId ||
        boleta.kind !== suggestion.side ||
        usedBoletas.has(boleta.id)
      ) {
        refuse(
          `A boleta escolhida não corresponde à movimentação de "${suggestion.name}".`,
          'BOLETA_INVALIDA',
        );
      }
      usedBoletas.add(decision.boleta_id);
    }
    const price = decision.preco ?? boleta?.unitPrice ?? suggestion.price;
    let newBoleta: PublishedMovement['newBoleta'] = null;
    if (!boleta && decision.registrar_boleta) {
      if (!suggestion.instrumentId) {
        refuse(
          `"${suggestion.name}" ainda não está identificado no cadastro: cadastre o ativo para registrar a boleta.`,
          'ATIVO_SEM_IDENTIFICACAO',
        );
      }
      if (price === null) {
        refuse(`Informe o preço da operação de "${suggestion.name}".`, 'PRECO_OBRIGATORIO');
      }
      newBoleta = {
        unitPrice: price,
        description: `Registrada ao confirmar a movimentação lida da carteira de ${input.dateLabel}.`,
      };
    }
    movements.push({
      kind: suggestion.side,
      instrumentId: suggestion.instrumentId,
      assetLabel: suggestion.name,
      quantity: suggestion.moved,
      unitPrice: price,
      amount: price === null ? suggestion.estimatedValue : round2(suggestion.moved * price),
      note: decision.nota ?? null,
      suggestion: {
        chave: suggestion.key,
        situacao: suggestion.situation,
        quantidade_anterior: suggestion.previousQuantity,
        quantidade: suggestion.quantity,
        preco_referencia: suggestion.price,
        valor_estimado: suggestion.estimatedValue,
      },
      boletaId: boleta?.id ?? null,
      newBoleta,
      previousPositionId: input.previousPositionId,
    });
  }
  return { movements, events, summary };
}
