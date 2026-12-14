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
