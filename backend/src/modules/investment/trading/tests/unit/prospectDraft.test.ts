import { describe, expect, it } from 'vitest';

import { operationDraftFromProspect } from '../../utils/prospectDraft';

const recommended = {
  id: 'p1',
  assetClass: 'credito_privado',
  stage: 'aprovado',
  title: 'CRI Securitizadora X 2030',
  category: 'cri',
  counterpartyName: 'Securitizadora X',
  indexer: 'IPCA',
  rate: 7.5,
  maturityDate: '2030-12-15',
  amount: 10_000_000,
  recommendation: 'Comprar para o FIDC High Brave',
  instrumentId: 'i1',
  instrumentName: 'CRI SEC X 24A0001',
  tradeOperationId: null,
};

describe('operação a partir do ativo recomendado (Novos Ativos)', () => {
  it('crédito vai como crédito privado, com o nome do Cadastro e a recomendação como tese', () => {
    const r = operationDraftFromProspect(recommended);
    expect(r).toEqual({
      ok: true,
      draft: {
        instrumentId: 'i1',
        assetLabel: 'CRI SEC X 24A0001',
        segment: 'credito_privado',
        privateCredit: true,
        issuer: 'Securitizadora X',
        indexer: 'IPCA',
        amount: 10_000_000,
        rate: 7.5,
        maturity: '2030-12-15',
        thesis: 'Comprar para o FIDC High Brave',
      },
    });
  });

  it('cota de FIDC é crédito privado; as demais cotas, não', () => {
    const fidc = operationDraftFromProspect({
      ...recommended,
      assetClass: 'credito_privado',
      category: 'cota_fidc',
    });
    const fii = operationDraftFromProspect({
      ...recommended,
      assetClass: 'ativos_reais',
      category: 'cota_fii',
    });
    expect(fidc.ok && fidc.draft).toMatchObject({ segment: 'fundos', privateCredit: true });
    expect(fii.ok && fii.draft).toMatchObject({ segment: 'fundos', privateCredit: false });
  });

  it('só o aprovado vai, e uma vez só', () => {
    expect(operationDraftFromProspect({ ...recommended, stage: 'conclusao' })).toMatchObject({
      code: 'ATIVO_NAO_RECOMENDADO',
    });
    expect(operationDraftFromProspect({ ...recommended, tradeOperationId: 'op1' })).toMatchObject({
      code: 'ATIVO_JA_NA_ESTEIRA',
    });
  });
});
