import { describe, expect, it } from 'vitest';

import { fundFormSchema, type FundDetail } from '../../schemas/fund.schemas';
import { toFundForm, toFundPayload } from '../../utils/fundForm';

const fund: FundDetail = {
  id: 'f1',
  cnpj: '08647754000140',
  nome: 'XEQUE-MATE FIMM',
  tipo_anbima: '331',
  gestora: { cnpj: '08647754000140', nome: 'HIGH GESTAO' },
  administrador: null,
  classes_ativas: 1,
  classes_encerradas: 0,
  pendencias: [],
  custodiante: null,
  auditor: null,
  escriturador: null,
  distribuidor: null,
  listado: null,
  ticker: null,
  condominio: null,
  taxas: { gestao: null, administracao: null, custodia: null },
  prazos: {
    aplicacao_cotizacao: null,
    aplicacao_liquidacao: null,
    resgate_cotizacao: null,
    resgate_liquidacao: null,
    contagem: null,
  },
  ficha: {
    taxa_performance: null,
    taxa_maxima_administracao: null,
    taxa_saida: null,
    classe_anbima: null,
    publico_alvo: null,
    tributacao: null,
    agencia_rating: null,
    minimos: { aplicacao_inicial: null, movimentacao: null, saldo: null },
    inicio: null,
    observacoes: null,
  },
  contas: [],
  vigente_desde: '2026-11-04',
  conhecido_desde: '2026-11-04T00:00:00.000Z',
  fontes_dos_campos: {},
  nomes_por_fonte: [],
  classes: [],
};

const parse = (form: ReturnType<typeof toFundForm>) => fundFormSchema.parse(form);

describe('formulário do fundo', () => {
  it('sem mexer em nada, a edição não manda nada', () => {
    expect(toFundPayload(parse(toFundForm(fund)), fund)).toEqual({});
  });

  it('manda só a taxa que mudou, com a vírgula do teclado brasileiro', () => {
    const form = { ...toFundForm(fund), taxa_gestao: '1,8', taxa_custodia: '0,05' };
    expect(toFundPayload(parse(form), fund)).toEqual({ taxas: { gestao: 1.8, custodia: 0.05 } });
  });

  it('apagar o prestador manda nulo; preencher manda o CNPJ só com os dígitos', () => {
    const form = {
      ...toFundForm(fund),
      gestora: { cnpj: '', nome: '' },
      auditor: { cnpj: '33.000.167/0001-01', nome: 'Auditoria X' },
    };
    expect(toFundPayload(parse(form), fund)).toEqual({
      gestora: null,
      auditor: { cnpj: '33000167000101', nome: 'Auditoria X' },
    });
  });

  it('fundo não listado não manda ticker', () => {
    const form = { ...toFundForm(fund), listado: 'nao', ticker: 'xqmt11' };
    expect(toFundPayload(parse(form), fund)).toEqual({ listado: false });
    const listed = { ...toFundForm(fund), listado: 'sim', ticker: 'xqmt11' };
    expect(toFundPayload(parse(listed), fund)).toEqual({ listado: true, ticker: 'XQMT11' });
  });

  it('fundo novo manda o que foi preenchido', () => {
    const form = {
      ...toFundForm(),
      cnpj: '11.222.333/0001-81',
      nome: 'Fundo Novo',
      contagem: 'uteis',
      resgate_cotizacao: '30',
    };
    expect(toFundPayload(parse(form))).toEqual({
      nome: 'Fundo Novo',
      prazos: { resgate_cotizacao: 30, contagem: 'uteis' },
    });
  });

  it('taxa fora de 0 a 100 e prazo com letra são recusados', () => {
    expect(fundFormSchema.safeParse({ ...toFundForm(fund), taxa_gestao: '120' }).success).toBe(
      false
    );
    expect(
      fundFormSchema.safeParse({ ...toFundForm(fund), resgate_cotizacao: 'D+30' }).success
    ).toBe(false);
  });
});
