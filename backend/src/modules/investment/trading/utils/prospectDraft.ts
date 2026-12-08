import { CATEGORY_SEGMENTS } from '@shared/domain/segments';

import type { Segment } from '../types/trading.types';

/**
 * A solicitação da esteira a partir de um ativo aprovado em Oportunidades › Novos Ativos
 * (pedido do usuário de 17/11/2026). Puro. A análise termina na aprovação da mesa; daqui em
 * diante a operação segue a esteira (análise de crédito, pré-trade, aprovação e comitê). O fundo
 * e a classe ficam com quem abre a operação.
 */

export interface ProspectOperationSource {
  id: string;
  assetClass: string;
  stage: string;
  title: string;
  category: string;
  counterpartyName: string | null;
  indexer: string | null;
  rate: number | null;
  maturityDate: string | null;
  amount: number | null;
  recommendation: string | null;
  instrumentId: string | null;
  instrumentName: string | null;
  tradeOperationId: string | null;
}

export interface OperationDraft {
  instrumentId: string | null;
  assetLabel: string;
  segment: Segment;
  privateCredit: boolean;
  issuer: string | null;
  indexer: string | null;
  amount: number | null;
  rate: number | null;
  maturity: string | null;
  thesis: string;
}

export function operationDraftFromProspect(
  source: ProspectOperationSource,
):
  | { ok: true; draft: OperationDraft }
  | { ok: false; code: 'ATIVO_NAO_RECOMENDADO' | 'ATIVO_JA_NA_ESTEIRA'; message: string } {
  if (source.stage !== 'aprovado') {
    return {
      ok: false,
      code: 'ATIVO_NAO_RECOMENDADO',
      message: 'Só o ativo aprovado vai para a esteira.',
    };
  }
  if (source.tradeOperationId) {
    return { ok: false, code: 'ATIVO_JA_NA_ESTEIRA', message: 'Este ativo já está na esteira.' };
  }
  const segment: Segment = CATEGORY_SEGMENTS[source.category] ?? 'renda_variavel';
  return {
    ok: true,
    draft: {
      instrumentId: source.instrumentId,
      assetLabel: source.instrumentName ?? source.title,
      segment,
      // FIDC é crédito privado e passa pela análise; as demais cotas, não.
      privateCredit: segment === 'credito_privado' || source.category === 'cota_fidc',
      issuer: source.counterpartyName,
      indexer: source.indexer,
      amount: source.amount,
      rate: source.rate,
      maturity: source.maturityDate,
      thesis: source.recommendation ?? '',
    },
  };
}
