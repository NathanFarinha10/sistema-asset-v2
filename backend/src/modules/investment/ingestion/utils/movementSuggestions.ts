/**
 * A leitura de movimentações da carteira (ADR 0008: função pura, metodologia versionada).
 *
 * Quando a quantidade de um ativo sobe ou cai de um dia para o outro, provavelmente houve uma
 * compra ou uma venda. O sistema **sugere** a leitura; quem decide é o analista, ao subir a
 * carteira: ou foi mesmo uma movimentação (e entra no histórico do fundo), ou foi outra coisa
 * (vencimento, amortização, ajuste) e fica só como ajuste. Aqui não se grava nada.
 *
 * A mesma leitura serve para conferir as boletas registradas: a boleta de compra ou venda do
 * mesmo ativo, na janela do dia, é a candidata a ter sido cumprida pela movimentação.
 */
import type { PositionMovement } from './consolidationStatement';

export const MOVEMENT_SUGGESTION_VERSION = '1.0.0';

const EPSILON = 1e-6;
const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export type MovementSide = 'compra' | 'venda';

export interface MovementSuggestion {
  /** A chave de comparação entre os dois dias: a mesma da posição no demonstrativo. */
  key: string;
  name: string;
  block: string;
  instrumentId: string | null;
  situation: 'nova' | 'encerrada' | 'quantidade';
  side: MovementSide;
  /** Quantidade de ontem e de hoje, com o sinal da operação (vendida é negativa). */
  previousQuantity: number;
  quantity: number;
  /** O tanto que se moveu, sempre positivo. */
  moved: number;
  /** Preço de referência: o do dia, ou o da véspera quando a posição foi encerrada. */
  price: number | null;
  /** `moved × price`, estimado: o preço do dia nem sempre é o da operação. */
  estimatedValue: number | null;
}

/** Os ativos cuja quantidade mudou entre a carteira anterior e a do dia (o caixa não entra). */
export function suggestMovements(positions: readonly PositionMovement[]): MovementSuggestion[] {
  const suggestions: MovementSuggestion[] = [];
  for (const position of positions) {
    if (position.block === 'caixa') continue;
    if (
      position.situation !== 'nova' &&
      position.situation !== 'encerrada' &&
      position.situation !== 'quantidade'
    ) {
      continue;
    }
    const previousQuantity = position.situation === 'nova' ? 0 : position.previousQuantity;
    const quantity = position.situation === 'encerrada' ? 0 : position.quantity;
    if (previousQuantity === null || quantity === null) continue;
    const delta = quantity - previousQuantity;
    if (Math.abs(delta) < EPSILON) continue;
    const price = position.price ?? position.previousPrice;
    const moved = Math.abs(delta);
    suggestions.push({
      key: position.key,
      name: position.name,
      block: position.block,
      instrumentId: position.instrumentId,
      situation: position.situation,
      side: delta > 0 ? 'compra' : 'venda',
      previousQuantity,
      quantity,
      moved,
      price,
      estimatedValue: price === null ? null : round2(moved * price),
    });
  }
  return suggestions;
}

/** O que a conferência precisa saber de uma boleta registrada. */
export interface BoletaToMatch {
  id: string;
  side: MovementSide;
  instrumentId: string;
  quantity: number;
}

export type BoletaSituation = 'confere' | 'quantidade_diferente' | 'sem_movimentacao';

export interface BoletaMatch {
  id: string;
  situation: BoletaSituation;
  /** As sugestões (chaves) que esta boleta poderia ter cumprido. */
  suggestionKeys: string[];
}

/**
 * Cruza as boletas da janela com as sugestões: mesmo ativo e mesmo sentido. `confere` quando a
 * quantidade é a mesma da movimentação lida; `quantidade_diferente` quando há movimentação do
 * mesmo ativo e sentido, mas de outra quantidade; `sem_movimentacao` quando o XML não mostra nada
 * (a boleta ainda não foi cumprida, ou foi cumprida em outro tamanho/ativo).
 */
export function matchBoletas(
  suggestions: readonly MovementSuggestion[],
  boletas: readonly BoletaToMatch[],
): BoletaMatch[] {
  return boletas.map((boleta) => {
    const candidates = suggestions.filter(
      (item) => item.instrumentId === boleta.instrumentId && item.side === boleta.side,
    );
    const exact = candidates.some(
      (item) => Math.abs(item.moved - boleta.quantity) <= Math.max(EPSILON, item.moved * 1e-6),
    );
    return {
      id: boleta.id,
      situation: exact
        ? 'confere'
        : candidates.length > 0
          ? 'quantidade_diferente'
          : 'sem_movimentacao',
      suggestionKeys: candidates.map((item) => item.key),
    };
  });
}
