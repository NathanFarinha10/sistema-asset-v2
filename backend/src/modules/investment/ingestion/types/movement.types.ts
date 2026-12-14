import type { PositionEventKind } from '@shared/domain/positionEvents';

/** Uma movimentação que o analista confirmou ao publicar a carteira (a sugestão lida do XML). */
export interface PublishedMovement {
  kind: 'compra' | 'venda';
  instrumentId: string | null;
  assetLabel: string;
  quantity: number;
  unitPrice: number | null;
  amount: number | null;
  note: string | null;
  suggestion: Record<string, unknown>;
  /** A boleta registrada que a movimentação cumpre. */
  boletaId: string | null;
  /** A boleta que faltava: nasce já cumprida, com este preço. */
  newBoleta: { unitPrice: number; description: string } | null;
  previousPositionId: string | null;
}

/** Um evento de posição que o analista identificou na variação de quantidade (vencimento, grupamento…). */
export interface PublishedPositionEvent {
  kind: PositionEventKind;
  instrumentId: string | null;
  assetLabel: string;
  quantityBefore: number;
  quantityAfter: number;
  factor: number | null;
  amount: number | null;
  note: string | null;
  suggestion: Record<string, unknown>;
  previousPositionId: string | null;
}
