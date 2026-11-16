import { describe, expect, it } from 'vitest';

import {
  annulBodySchema,
  assetDetailResponseSchema,
  manualBodySchema,
  pricesResponseSchema,
  requestResponseSchema,
} from '../../schemas/prices.schemas';

const OVERVIEW = {
  precos: {
    data: '2026-09-24',
    politica: {
      versao_do_motor: '1.1.0',
      versao_da_politica: '1.1.0',
      precedencia: ['manual', 'xml_anbima', 'memoria_de_calculo'],
      precedencia_fundo_da_casa: ['manual', 'memoria_de_calculo', 'xml_anbima'],
      antigo_apos_dias: 4,
      variacao_limite_pct: 5,
      janela_dias: 120,
    },
    carteiras: 16,
    totais: {
      ativos: 139,
      com_preco: 139,
      sem_preco: 0,
      antigos: 32,
      fora_do_padrao: 2,
      manuais: 0,
    },
    linhas_sem_cadastro: { quantidade: 10, valor: 1909394 },
    pedidos_pendentes: 0,
    ativos: [
      {
        instrumento_id: '9c99f64c-26d6-4acb-83bc-9dbe53dfed0d',
        nome: 'TGAR11',
        categoria: 'cota_fundo',
        fundo_da_casa: false,
        preco: 43.7,
        fonte: 'memoria_de_calculo',
        data: '2026-09-24',
        idade_dias: 0,
        preco_anterior: 44.05,
        fonte_anterior: 'memoria_de_calculo',
        data_anterior: '2026-09-23',
        variacao_pct: -0.7946,
        marcas: [],
        valor_nas_carteiras: 2354468.6,
        carteiras: [
          {
            classe_id: '08fc74fc-092a-43f9-b512-5c13051ef4ad',
            fundo: 'DAMA FUNDO DE INVESTIMENTO IMOBILIARIO RESPONSABIL',
            classe: 'Classe única',
            valor: 2349093.5,
          },
        ],
      },
    ],
  },
};

const DETAIL = {
  ativo: {
    instrumento_id: '9c99f64c-26d6-4acb-83bc-9dbe53dfed0d',
    nome: 'TGAR11',
    categoria: 'cota_fundo',
    fundo_da_casa: false,
    data_referencia: '2026-09-24',
    preco: 43.7,
    fonte: 'memoria_de_calculo',
    data: '2026-09-24',
    idade_dias: 0,
    preco_anterior: 44.05,
    fonte_anterior: 'memoria_de_calculo',
    data_anterior: '2026-09-23',
    variacao_pct: -0.7946,
    marcas: [],
    observacoes: [
      {
        data: '2026-09-24',
        fonte: 'memoria_de_calculo',
        preco: 43.7,
        fundo: 'DAMA FUNDO',
        classe: 'Classe única',
        referencia: 'ref',
      },
      {
        data: '2026-09-24',
        fonte: 'manual',
        preco: 44,
        fundo: null,
        classe: null,
        referencia: null,
      },
    ],
    precos_manuais: [
      {
        id: 'm1',
        data: '2026-09-24',
        preco: 44,
        motivo: 'Fonte fora do ar',
        pedido_por: 'Fulano',
        aprovado_por: 'Beltrano',
        registrado_em: '2026-11-16T12:00:00.000Z',
        anulado_em: null,
        anulado_por: null,
        motivo_da_anulacao: null,
        pedido_de_anulacao_id: null,
      },
    ],
  },
};

describe('pricesResponseSchema', () => {
  it('lê a visão geral do contrato', () => {
    const parsed = pricesResponseSchema.parse(OVERVIEW).precos;
    expect(parsed.politica.antigo_apos_dias).toBe(4);
    expect(parsed.totais.antigos).toBe(32);
    expect(parsed.linhas_sem_cadastro.valor).toBe(1909394);
    expect(parsed.ativos[0]?.carteiras[0]?.classe).toBe('Classe única');
  });

  it('aceita preço, fonte e datas nulos (ativo sem preço)', () => {
    const base = OVERVIEW.precos.ativos[0];
    const bare = {
      ...base,
      preco: null,
      fonte: null,
      data: null,
      idade_dias: null,
      preco_anterior: null,
      fonte_anterior: null,
      data_anterior: null,
      variacao_pct: null,
      categoria: null,
      marcas: ['sem_preco', 'marca_nova'],
    };
    const parsed = pricesResponseSchema.parse({
      precos: { ...OVERVIEW.precos, ativos: [bare] },
    });
    expect(parsed.precos.ativos[0]?.marcas).toEqual(['sem_preco', 'marca_nova']);
  });

  it('recusa resposta sem os totais', () => {
    const broken = { ...OVERVIEW.precos, totais: undefined };
    expect(pricesResponseSchema.safeParse({ precos: broken }).success).toBe(false);
  });
});

describe('assetDetailResponseSchema', () => {
  it('lê o detalhe com observação manual sem fundo', () => {
    const parsed = assetDetailResponseSchema.parse(DETAIL).ativo;
    expect(parsed.observacoes[1]?.fundo).toBeNull();
    expect(parsed.precos_manuais[0]?.aprovado_por).toBe('Beltrano');
    expect(parsed.precos_manuais[0]?.pedido_de_anulacao_id).toBeNull();
  });
});

describe('corpos', () => {
  it('lê a resposta 202 dos pedidos', () => {
    expect(requestResponseSchema.parse({ pedido_id: 'p1' }).pedido_id).toBe('p1');
  });

  it('valida o corpo do preço manual', () => {
    const ok = manualBodySchema.safeParse({
      instrumento_id: 'a',
      data: '2026-09-24',
      preco: 44,
      motivo: '  Fonte fora do ar hoje  ',
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.motivo).toBe('Fonte fora do ar hoje');
    const body = { instrumento_id: 'a', data: '2026-09-24', preco: 44, motivo: 'curto' };
    expect(manualBodySchema.safeParse(body).success).toBe(false);
    const zero = { ...body, motivo: 'motivo longo o bastante', preco: 0 };
    expect(manualBodySchema.safeParse(zero).success).toBe(false);
  });

  it('exige motivo de pelo menos 10 caracteres na anulação', () => {
    expect(annulBodySchema.safeParse({ motivo: 'curto' }).success).toBe(false);
    expect(annulBodySchema.safeParse({ motivo: 'preço digitado errado' }).success).toBe(true);
  });
});
