import { AppError } from '@shared/errors';

import type { MovementDecision } from '../schemas/dailyPortfolioSchemas';
import type { PublishedMovement } from '../types/movement.types';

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
}

function refuse(message: string, code: string): never {
  throw new AppError(message, 422, { code });
}

/**
 * Transforma as decisões do analista nas movimentações a gravar. Toda sugestão precisa de uma
 * decisão (movimentação ou ajuste): publicar sem decidir é recusado, para que nada que o XML
 * sugeriu passe em silêncio. A boleta escolhida tem de ser do mesmo ativo e sentido e só
 * cumpre uma movimentação.
 */
export function resolveMovementDecisions(input: {
  suggestions: readonly MovementSuggestion[];
  decisions: readonly MovementDecision[];
  boletas: readonly DecidableBoleta[];
  previousPositionId: string | null;
  /** A data da carteira, no texto da boleta registrada (dd/mm/aaaa). */
  dateLabel: string;
}): { movements: PublishedMovement[]; summary: DecisionSummary[] } {
  const byKey = new Map<string, MovementDecision>();
  for (const decision of input.decisions) {
    if (byKey.has(decision.chave)) {
      refuse('Há mais de uma decisão para a mesma movimentação.', 'DECISAO_REPETIDA');
    }
    byKey.set(decision.chave, decision);
  }
  const usedBoletas = new Set<string>();
  const movements: PublishedMovement[] = [];
  const summary: DecisionSummary[] = [];

  for (const suggestion of input.suggestions) {
    const decision = byKey.get(suggestion.key);
    if (!decision) {
      refuse(
        `Decida a movimentação sugerida de "${suggestion.name}": é uma movimentação ou um ajuste?`,
        'MOVIMENTACAO_SEM_DECISAO',
      );
    }
    summary.push({
      key: suggestion.key,
      decision: decision.decisao,
      boletaId: decision.decisao === 'movimentacao' ? (decision.boleta_id ?? null) : null,
      registerBoleta:
        decision.decisao === 'movimentacao' && !decision.boleta_id && !!decision.registrar_boleta,
      note: decision.nota ?? null,
    });
    if (decision.decisao === 'ajuste') continue;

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
  return { movements, summary };
}
