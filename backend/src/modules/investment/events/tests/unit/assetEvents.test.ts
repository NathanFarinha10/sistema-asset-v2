import { describe, expect, it } from 'vitest';

import { checkAssetDraft, type AssetEventDraft } from '../../utils/assetEvents';

const draft = (over: Partial<AssetEventDraft> = {}): AssetEventDraft => ({
  instrumentId: 'i1',
  kind: 'rendimento',
  recordDate: '2026-10-30',
  paymentDate: '2026-11-13',
  perUnit: 0.85,
  ...over,
});

describe('checkAssetDraft', () => {
  const today = '2026-11-15';

  it('aceita o evento válido', () => {
    expect(checkAssetDraft(draft(), [], today)).toEqual({ ok: true });
  });

  it('recusa valor não positivo', () => {
    expect(checkAssetDraft(draft({ perUnit: 0 }), [], today)).toMatchObject({
      ok: false,
      code: 'VALOR_INVALIDO',
    });
  });

  it('recusa data com futura', () => {
    expect(checkAssetDraft(draft({ recordDate: '2026-11-20' }), [], today)).toMatchObject({
      ok: false,
      code: 'DATA_COM_FUTURA',
    });
  });

  it('recusa pagamento antes da data com', () => {
    expect(checkAssetDraft(draft({ paymentDate: '2026-10-29' }), [], today)).toMatchObject({
      ok: false,
      code: 'PAGAMENTO_ANTES_DA_DATA_COM',
    });
  });

  it('recusa o mesmo tipo na mesma data com, mas não o anulado', () => {
    const existing = [{ kind: 'rendimento', recordDate: '2026-10-30', annulledAt: null }];
    expect(checkAssetDraft(draft(), existing, today)).toMatchObject({ code: 'EVENTO_REPETIDO' });
    expect(checkAssetDraft(draft(), [{ ...existing[0], annulledAt: new Date() }], today)).toEqual({
      ok: true,
    });
  });

  it('recusa evento depois do vencimento e um segundo vencimento', () => {
    const existing = [{ kind: 'vencimento', recordDate: '2026-10-15', annulledAt: null }];
    expect(checkAssetDraft(draft(), existing, today)).toMatchObject({ code: 'ATIVO_VENCIDO' });
    expect(
      checkAssetDraft(draft({ kind: 'vencimento', recordDate: '2026-10-16' }), existing, today),
    ).toMatchObject({ code: 'VENCIMENTO_REPETIDO' });
  });
});
