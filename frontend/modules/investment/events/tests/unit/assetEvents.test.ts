import { describe, expect, it } from 'vitest';

import {
  assetAnnulResponseSchema,
  assetCreateResponseSchema,
  assetDetailResponseSchema,
  assetOverviewResponseSchema,
  assetPreviewResponseSchema,
} from '../../schemas/assetEvents.schemas';
import {
  TAB_PARAMS_RESET,
  assetEventKey,
  assetOriginLabel,
  assetPreviewKey,
  assetSituation,
  buildAssetCreateBody,
  buildAssetPreviewBody,
  canAnnulAsset,
  dataComLabel,
  emptyAssetForm,
  parseAssetEventKey,
  parseTab,
  pendingRequestsText,
  type AssetEventForm,
} from '../../utils/assetEvents';
import { hrefWith } from '../../utils/events';

const OVERVIEW = {
  eventos_de_ativos: {
    versao: '1.0.0',
    tipos: [
      { id: 'rendimento', nome: 'Rendimento' },
      { id: 'juros', nome: 'Juros' },
      { id: 'amortizacao', nome: 'Amortização' },
      { id: 'vencimento', nome: 'Vencimento' },
    ],
    pedidos_pendentes: 0,
    ativos: [{ id: '9c99f64c-26d6-4acb-83bc-9dbe53dfed0d', nome: 'TGAR11' }],
    eventos: [
      {
        id: '5bb2fd2a-3364-4410-8860-6f9f66a44905',
        instrumento_id: '9c99f64c-26d6-4acb-83bc-9dbe53dfed0d',
        instrumento: 'TGAR11',
        tipo: 'rendimento',
        tipo_nome: 'Rendimento',
        data_com: '2026-10-30',
        data_pagamento: '2026-11-13',
        valor_por_unidade: 0.11,
        nota: 'TESTE (desenvolvimento): conferência do fluxo',
        pedido_por: 'Fulano',
        aprovado_por: null,
        registrado_em: '2026-11-15T15:50:00.000Z',
        anulado_em: '2026-11-15T15:50:01.000Z',
        anulado_por: null,
        motivo_da_anulacao: 'TESTE (desenvolvimento): conferência',
        pedido_de_anulacao_id: null,
      },
    ],
  },
};

const DETAIL = {
  evento: {
    id: 'e1',
    instrumento_id: 'i1',
    instrumento: 'TGAR11',
    tipo: 'rendimento',
    tipo_nome: 'Rendimento',
    data_com: '2026-10-30',
    data_pagamento: '2026-11-13',
    valor_por_unidade: 0.11,
    nota: null,
    pedido_por: 'Fulano',
    aprovado_por: 'Beltrano',
    registrado_em: '2026-11-15T15:50:00.000Z',
    anulado_em: null,
    anulado_por: null,
    motivo_da_anulacao: null,
  },
};

const PREVIEW = { instrumento: 'TGAR11', data_ex: '2026-11-03' };

function makeForm(overrides: Partial<AssetEventForm> = {}): AssetEventForm {
  return {
    ...emptyAssetForm(),
    instrumentId: 'i1',
    type: 'rendimento',
    dataCom: '2026-10-30',
    paymentDate: '2026-11-13',
    unitValue: '0,11',
    reason: 'Comunicado ao mercado de 30/10',
    ...overrides,
  };
}

describe('schemas das respostas de eventos de ativos', () => {
  it('lê a visão geral, com campos nulos', () => {
    const parsed = assetOverviewResponseSchema.parse(OVERVIEW).eventos_de_ativos;
    expect(parsed.tipos).toHaveLength(4);
    expect(parsed.eventos[0]?.aprovado_por).toBeNull();
    expect(parsed.eventos[0]?.instrumento).toBe('TGAR11');
  });

  it('recusa tipo de evento desconhecido', () => {
    const [event] = OVERVIEW.eventos_de_ativos.eventos;
    const bad = {
      eventos_de_ativos: {
        ...OVERVIEW.eventos_de_ativos,
        eventos: [{ ...event, tipo: 'bonificacao' }],
      },
    };
    expect(assetOverviewResponseSchema.safeParse(bad).success).toBe(false);
  });

  it('lê o detalhe, que não traz o pedido de anulação', () => {
    const parsed = assetDetailResponseSchema.parse(DETAIL).evento;
    expect(parsed.instrumento).toBe('TGAR11');
    expect(parsed.aprovado_por).toBe('Beltrano');
    expect(parsed.pedido_de_anulacao_id).toBeUndefined();
  });

  it('lê a conferência, com e sem data ex', () => {
    expect(assetPreviewResponseSchema.parse(PREVIEW)).toEqual({
      instrumento: 'TGAR11',
      data_ex: '2026-11-03',
    });
    const withoutExDate = assetPreviewResponseSchema.parse({
      instrumento: 'TGAR11',
      data_ex: null,
    });
    expect(withoutExDate.data_ex).toBeNull();
    expect(assetPreviewResponseSchema.safeParse({ data_ex: '2026-11-03' }).success).toBe(false);
  });

  it('lê as respostas de pedido', () => {
    expect(assetCreateResponseSchema.parse({ pedido_id: 'p1' })).toEqual({ pedido_id: 'p1' });
    expect(assetAnnulResponseSchema.parse({ pedido_id: 'p2' }).pedido_id).toBe('p2');
    expect(assetCreateResponseSchema.safeParse({}).success).toBe(false);
  });
});
describe('parseTab e a troca de aba', () => {
  it('cai em "cota" sem parâmetro ou com valor desconhecido', () => {
    expect(parseTab(null)).toBe('cota');
    expect(parseTab('x')).toBe('cota');
    expect(parseTab('ativos')).toBe('ativos');
  });

  it('limpa os parâmetros da outra aba e guarda o resto', () => {
    const href = hrefWith('/operacao/backoffice/eventos', 'classe=c1&tipo=juros&data=2026-01-02', {
      ...TAB_PARAMS_RESET,
      aba: 'ativos',
    });
    expect(href).toBe('/operacao/backoffice/eventos?data=2026-01-02&aba=ativos');
    expect(
      hrefWith('/operacao/backoffice/eventos', 'aba=ativos&evento=e1', {
        ...TAB_PARAMS_RESET,
        aba: null,
      })
    ).toBe('/operacao/backoffice/eventos');
  });
});

describe('rótulos', () => {
  it('troca "Data com" por "Vencimento" no vencimento', () => {
    expect(dataComLabel('vencimento')).toBe('Vencimento');
    expect(dataComLabel('juros')).toBe('Data com');
    expect(dataComLabel('')).toBe('Data com');
  });

  it('diz quem pediu e aprovou', () => {
    expect(assetOriginLabel({ pedido_por: 'Ana', aprovado_por: 'Bruno' })).toBe(
      'Pedido por Ana, aprovado por Bruno'
    );
    expect(assetOriginLabel({ pedido_por: null, aprovado_por: null })).toBe('Pedido');
  });

  it('flexiona o aviso de pedidos pendentes', () => {
    expect(pendingRequestsText(1)).toBe('1 pedido de evento de ativo aguardando aprovação.');
    expect(pendingRequestsText(3)).toBe('3 pedidos de evento de ativo aguardando aprovação.');
  });
});

describe('situação e anulação', () => {
  it('distingue lançado, anulado e anulação pedida', () => {
    expect(assetSituation({ anulado_em: null, pedido_de_anulacao_id: null })).toBe('launched');
    expect(assetSituation({ anulado_em: null })).toBe('launched');
    const pending = { anulado_em: null, pedido_de_anulacao_id: 'p1' };
    expect(assetSituation(pending)).toBe('annul_pending');
    const annulled = { anulado_em: '2026-11-15T00:00:00Z', pedido_de_anulacao_id: null };
    expect(assetSituation(annulled)).toBe('annulled');
  });

  it('só oferece anular a quem escreve, em evento lançado e sem pedido aberto', () => {
    const open = { anulado_em: null, pedido_de_anulacao_id: null };
    expect(canAnnulAsset(open, true)).toBe(true);
    expect(canAnnulAsset(open, false)).toBe(false);
    expect(canAnnulAsset({ ...open, pedido_de_anulacao_id: 'p1' }, true)).toBe(false);
    expect(canAnnulAsset({ ...open, anulado_em: '2026-11-15T00:00:00Z' }, true)).toBe(false);
  });
});

describe('chaves', () => {
  it('leva o id e a versão na chave do detalhe', () => {
    const key = assetEventKey('abc-1', 3);
    expect(key).toBe('asset:abc-1#3');
    expect(parseAssetEventKey(key)).toBe('abc-1');
    expect(parseAssetEventKey('outra')).toBe('');
  });
});

describe('buildAssetPreviewBody e buildAssetCreateBody', () => {
  it('monta o corpo, aceitando vírgula decimal', () => {
    const built = buildAssetPreviewBody(makeForm({ unitValue: '1.234,5' }));
    expect(built).toEqual({
      ok: true,
      body: {
        instrumento_id: 'i1',
        tipo: 'rendimento',
        data_com: '2026-10-30',
        data_pagamento: '2026-11-13',
        valor_por_unidade: 1234.5,
      },
    });
  });

  it('recusa valor que não é número, zero e negativo', () => {
    const text = buildAssetPreviewBody(makeForm({ unitValue: 'abc' }));
    expect(text).toEqual({ ok: false, message: 'Informe o valor por unidade, em número.' });
    const zero = buildAssetPreviewBody(makeForm({ unitValue: '0' }));
    expect(zero).toEqual({
      ok: false,
      message: 'O valor por unidade precisa ser maior que zero.',
    });
    expect(buildAssetPreviewBody(makeForm({ unitValue: '-1' })).ok).toBe(false);
    expect(buildAssetPreviewBody(makeForm({ unitValue: '' })).ok).toBe(false);
  });

  it('pede ativo, tipo e datas', () => {
    expect(buildAssetPreviewBody(makeForm({ instrumentId: '' }))).toEqual({
      ok: false,
      message: 'Escolha o ativo.',
    });
    expect(buildAssetPreviewBody(makeForm({ type: '' }))).toEqual({
      ok: false,
      message: 'Escolha o tipo do evento.',
    });
    expect(buildAssetPreviewBody(makeForm({ dataCom: '' })).ok).toBe(false);
    expect(buildAssetPreviewBody(makeForm({ paymentDate: '' })).ok).toBe(false);
  });

  it('exige motivo de 10 caracteres e limita a nota a 500', () => {
    const short = buildAssetCreateBody(makeForm({ reason: 'curto' }));
    expect(short.ok).toBe(false);
    const long = buildAssetCreateBody(makeForm({ note: 'x'.repeat(501) }));
    expect(long).toEqual({ ok: false, message: 'A nota tem no máximo 500 caracteres.' });
  });

  it('omite a nota vazia e leva a nota preenchida, sem espaços nas pontas', () => {
    const without = buildAssetCreateBody(makeForm({ note: '   ' }));
    expect(without.ok && 'nota' in without.body).toBe(false);
    const withNote = buildAssetCreateBody(makeForm({ note: ' conferido ' }));
    expect(withNote.ok && withNote.body.nota).toBe('conferido');
    expect(withNote.ok && withNote.body.motivo).toBe('Comunicado ao mercado de 30/10');
  });
});

describe('assetPreviewKey', () => {
  it('muda com ativo, tipo, datas e valor; nota e motivo não invalidam a conferência', () => {
    const base = assetPreviewKey(makeForm());
    expect(assetPreviewKey(makeForm({ note: 'outra', reason: 'outro motivo longo' }))).toBe(base);
    expect(assetPreviewKey(makeForm({ unitValue: '0,12' }))).not.toBe(base);
    expect(assetPreviewKey(makeForm({ type: 'juros' }))).not.toBe(base);
    expect(assetPreviewKey(makeForm({ dataCom: '2026-10-29' }))).not.toBe(base);
    expect(assetPreviewKey(makeForm({ paymentDate: '2026-11-14' }))).not.toBe(base);
    expect(assetPreviewKey(makeForm({ instrumentId: 'i2' }))).not.toBe(base);
  });
});
