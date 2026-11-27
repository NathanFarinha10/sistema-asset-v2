import { describe, expect, it } from 'vitest';

import { fundFormSchema, type FundDetail } from '../../schemas/fund.schemas';
import { toFundForm, toFundPayload } from '../../utils/fundForm';

const fund: FundDetail = {
  id: 'f1',
  cnpj: '08647754000140',
  nome: 'XEQUE-MATE FIMM',
  tipo_anbima: '331',
  classe_anbima: null,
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
  listagem: null,
  gestor_usuario: null,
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

  it('o formulário não tem campo de taxa: as taxas moram no cronograma da aba Taxas', () => {
    expect(Object.keys(toFundForm(fund)).filter((key) => key.startsWith('taxa'))).toEqual([]);
    const withFees: FundDetail = {
      ...fund,
      taxas: { gestao: 1.8, administracao: 0.2, custodia: 0 },
    };
    expect(toFundPayload(parse(toFundForm(withFees)), withFees)).toEqual({});
  });

  it('o tipo do fundo é a classe ANBIMA da ficha: escolher manda na ficha; tirar manda nulo', () => {
    const chosen = { ...toFundForm(fund), classe_anbima: 'fii' };
    expect(toFundPayload(parse(chosen), fund)).toEqual({ ficha: { classe_anbima: 'fii' } });
    const typed: FundDetail = { ...fund, classe_anbima: 'fii' };
    expect(toFundPayload(parse(toFundForm(typed)), typed)).toEqual({});
    const cleared = { ...toFundForm(typed), classe_anbima: '' };
    expect(toFundPayload(parse(cleared), typed)).toEqual({ ficha: { classe_anbima: null } });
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

  it('fundo não listado não manda ticker; qualquer listagem, inclusive CETIP, leva o ticker', () => {
    const form = { ...toFundForm(fund), listagem: 'nao_listado', ticker: 'xqmt11' };
    expect(toFundPayload(parse(form), fund)).toEqual({ listagem: 'nao_listado' });
    const bolsa = { ...toFundForm(fund), listagem: 'bolsa', ticker: 'xqmt11' };
    expect(toFundPayload(parse(bolsa), fund)).toEqual({ listagem: 'bolsa', ticker: 'XQMT11' });
    const cetip = { ...toFundForm(fund), listagem: 'balcao_organizado', ticker: 'xqmt11' };
    expect(toFundPayload(parse(cetip), fund)).toEqual({
      listagem: 'balcao_organizado',
      ticker: 'XQMT11',
    });
  });

  it('o gestor é um usuário: escolher manda o id; tirar manda nulo', () => {
    const chosen = { ...toFundForm(fund), gestor_usuario_id: 'u-1' };
    expect(toFundPayload(parse(chosen), fund)).toEqual({ gestor_usuario_id: 'u-1' });
    const withManager: FundDetail = { ...fund, gestor_usuario: { id: 'u-1', nome: 'Ana' } };
    expect(toFundPayload(parse(toFundForm(withManager)), withManager)).toEqual({});
    const cleared = { ...toFundForm(withManager), gestor_usuario_id: '' };
    expect(toFundPayload(parse(cleared), withManager)).toEqual({ gestor_usuario_id: null });
  });

  it('o nome do fundo vai sempre em maiúsculas', () => {
    const form = { ...toFundForm(fund), nome: 'Xeque-Mate Fimm II' };
    expect(toFundPayload(parse(form), fund)).toEqual({ nome: 'XEQUE-MATE FIMM II' });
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
      nome: 'FUNDO NOVO',
      prazos: { resgate_cotizacao: 30, contagem: 'uteis' },
    });
  });

  it('prazo com letra é recusado', () => {
    expect(
      fundFormSchema.safeParse({ ...toFundForm(fund), resgate_cotizacao: 'D+30' }).success
    ).toBe(false);
  });
});
