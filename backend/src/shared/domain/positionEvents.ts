/**
 * Eventos de posição: o que o analista identifica, ao subir a carteira, quando a quantidade de um
 * ativo muda por um motivo que não é compra nem venda. Cada tipo tem o seu significado e os seus
 * detalhes, porque cada um mexe de um jeito na rentabilidade do ativo: o vencimento encerra a
 * posição, a amortização devolve capital, a bonificação cria quantidade sem custo e o grupamento
 * e o desdobramento só refazem a escala (o valor da posição não muda). Por isso um tipo nunca
 * vale pelo outro.
 */

export const POSITION_EVENT_KINDS = [
  'vencimento',
  'amortizacao',
  'bonificacao',
  'grupamento',
  'desdobramento',
  'outro',
] as const;

export type PositionEventKind = (typeof POSITION_EVENT_KINDS)[number];

export const POSITION_EVENT_LABELS: Record<PositionEventKind, string> = {
  vencimento: 'Vencimento',
  amortizacao: 'Amortização',
  bonificacao: 'Bonificação',
  grupamento: 'Grupamento',
  desdobramento: 'Desdobramento',
  outro: 'Outro evento',
};

/** Para onde a quantidade da posição vai em cada tipo de evento. */
export const POSITION_EVENT_DIRECTION: Record<
  PositionEventKind,
  'diminui' | 'aumenta' | 'qualquer'
> = {
  vencimento: 'diminui',
  amortizacao: 'diminui',
  bonificacao: 'aumenta',
  grupamento: 'diminui',
  desdobramento: 'aumenta',
  outro: 'qualquer',
};

/** Os tipos que exigem o fator: quantas cotas viram uma (grupamento) ou nascem de uma (desdobramento). */
export const POSITION_EVENT_NEEDS_FACTOR: readonly PositionEventKind[] = [
  'grupamento',
  'desdobramento',
];
