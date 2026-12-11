import { describe, expect, it } from 'vitest';

import type { CapitalFlow, FundFlows } from '../../schemas/capitalFlows.schemas';
import {
  activeClasses,
  buildCorrectionBody,
  buildFlowBody,
  emptyFlowForm,
  flowTotals,
  parseAmount,
  DEFAULT_HISTORY_FILTER,
  filterHistory,
  flowStatus,
  flowToForm,
  periodStart,
  rulesText,
  splitFlows,
} from '../../utils/capitalFlows';

const TODAY = '2026-12-11';
const closedRules = { aporte: true, resgate: false, oferta_obrigatoria: true };
const openRules = { aporte: true, resgate: true, oferta_obrigatoria: false };

const filled = (over: Partial<ReturnType<typeof emptyFlowForm>> = {}) => ({
  ...emptyFlowForm('c1', TODAY),
  amount: '1.500.000,50',
  ...over,
});

describe('valor digitado', () => {
  it('lê pt-BR e en; vazio e lixo viram nulo, nunca zero', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('1234.5')).toBe(1234.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});

describe('corpo do lançamento', () => {
  it('a identificação vai aparada e some quando vazia', () => {
    const named = buildFlowBody(
      'aporte',
      filled({ label: '  Resgate do cotista X ' }),
      openRules,
      TODAY
    );
    expect(named.ok && named.body.identificacao).toBe('Resgate do cotista X');
    const blank = buildFlowBody('aporte', filled({ label: '   ' }), openRules, TODAY);
    expect(blank.ok && blank.body.identificacao).toBeNull();
  });

  it('fundo aberto: aporte sem oferta, com valor e data', () => {
    const result = buildFlowBody('aporte', filled({ offering: 'ignorada' }), openRules, TODAY);
    expect(result).toEqual({
      ok: true,
      body: {
        classe_id: 'c1',
        tipo: 'aporte',
        data_liquidacao: TODAY,
        data_solicitacao: TODAY,
        valor: 1500000.5,
        cotas: null,
        oferta: null,
        identificacao: null,
        nota: null,
      },
    });
  });

  it('fundo fechado: a oferta é obrigatória e vai no corpo', () => {
    expect(buildFlowBody('aporte', filled(), closedRules, TODAY)).toMatchObject({
      ok: false,
      message: expect.stringContaining('oferta'),
    });
    const ok = buildFlowBody('aporte', filled({ offering: ' 5ª emissão ' }), closedRules, TODAY);
    expect(ok.ok && ok.body.oferta).toBe('5ª emissão');
  });

  it('recusa valor zero ou ilegível, classe vazia e cotas inválidas', () => {
    const fails = (form: ReturnType<typeof filled>) =>
      buildFlowBody('aporte', form, openRules, TODAY).ok;
    expect(fails(filled({ amount: '0' }))).toBe(false);
    expect(fails(filled({ amount: 'x' }))).toBe(false);
    expect(fails(filled({ classId: '' }))).toBe(false);
    expect(fails(filled({ quotas: '-3' }))).toBe(false);
    expect(fails(filled({ quotas: '1.000,5' }))).toBe(true);
  });
});

describe('totais dos lançamentos', () => {
  const flow = (over: Partial<CapitalFlow>): CapitalFlow => ({
    id: 'x',
    classe_id: 'c1',
    classe_nome: 'Classe única',
    tipo: 'aporte',
    tipo_rotulo: 'Aporte',
    canal: 'movimentacao',
    oferta: null,
    identificacao: null,
    corrige_id: null,
    corrigido_por_id: null,
    data_liquidacao: '2026-11-01',
    data_solicitacao: null,
    futuro: false,
    valor: 100,
    cotas: null,
    fonte: 'manual',
    nota: null,
    lancado_por: null,
    lancado_em: '2026-11-01T00:00:00Z',
    anulado_em: null,
    motivo_da_anulacao: null,
    ...over,
  });

  it('soma aportes e resgates vigentes; o anulado não conta', () => {
    const totals = flowTotals([
      flow({ valor: 1000 }),
      flow({ tipo: 'resgate', valor: 250.25 }),
      flow({ valor: 999, anulado_em: '2026-11-02T00:00:00Z' }),
    ]);
    expect(totals).toEqual({ inflows: 1000, outflows: 250.25, net: 749.75, count: 2 });
  });

  it('sem lançamento, tudo zero e contagem zero (a tela diz "sem registro")', () => {
    expect(flowTotals([])).toEqual({ inflows: 0, outflows: 0, net: 0, count: 0 });
  });
});

describe('classes e regras', () => {
  it('só as classes não encerradas aceitam lançamento', () => {
    const fund = {
      classes: [
        { id: 'a', nome: 'Sênior', encerrada_em: null },
        { id: 'b', nome: 'Antiga', encerrada_em: '2025-02-08' },
      ],
    } as FundFlows;
    expect(activeClasses(fund).map((c) => c.id)).toEqual(['a']);
  });

  it('o texto diz o que cada condomínio capta', () => {
    expect(rulesText('fechado')).toContain('nova oferta');
    expect(rulesText('aberto')).toContain('resgate');
    expect(rulesText(null)).toContain('não está classificado');
  });
});

describe('datas de solicitação e liquidação', () => {
  const resgate = (over: Partial<ReturnType<typeof emptyFlowForm>> = {}) =>
    buildFlowBody('resgate', filled(over), openRules, TODAY);

  it('a liquidação pode ser futura; o resgate a liquidar leva as duas datas', () => {
    const result = resgate({ requestDate: '2026-12-10', settlementDate: '2027-01-15' });
    expect(result).toMatchObject({
      ok: true,
      body: { tipo: 'resgate', data_solicitacao: '2026-12-10', data_liquidacao: '2027-01-15' },
    });
  });

  it('o resgate exige a solicitação; o aporte pode ir sem ela', () => {
    expect(resgate({ requestDate: '' })).toMatchObject({
      ok: false,
      message: expect.stringContaining('solicitação'),
    });
    const aporte = buildFlowBody('aporte', filled({ requestDate: '' }), openRules, TODAY);
    expect(aporte.ok && aporte.body.data_solicitacao).toBeNull();
  });

  it('a solicitação não é futura e a liquidação não vem antes dela', () => {
    expect(resgate({ requestDate: '2026-12-12', settlementDate: '2027-01-15' }).ok).toBe(false);
    expect(resgate({ requestDate: '2026-12-10', settlementDate: '2026-12-09' }).ok).toBe(false);
    expect(resgate({ requestDate: '2026-12-10', settlementDate: '2026-12-10' }).ok).toBe(true);
  });
});

describe('passado e futuro', () => {
  const base = {
    id: 'x',
    classe_id: 'c1',
    classe_nome: 'Classe única',
    tipo: 'resgate',
    tipo_rotulo: 'Resgate',
    canal: 'movimentacao',
    oferta: null,
    identificacao: null,
    corrige_id: null,
    corrigido_por_id: null,
    data_solicitacao: null,
    cotas: null,
    fonte: 'manual',
    nota: null,
    lancado_por: null,
    lancado_em: '2026-12-01T00:00:00Z',
    anulado_em: null,
    motivo_da_anulacao: null,
    valor: 10,
  };

  it('separa o liquidado do a liquidar pelo que o servidor marcou, e ordena o futuro pela liquidação mais próxima', () => {
    const { settled, upcoming } = splitFlows([
      { ...base, id: 'a', data_liquidacao: '2026-12-01', futuro: false },
      { ...base, id: 'b', data_liquidacao: '2027-02-01', futuro: true },
      { ...base, id: 'c', data_liquidacao: '2027-01-10', futuro: true },
    ]);
    expect(settled.map((f) => f.id)).toEqual(['a']);
    expect(upcoming.map((f) => f.id)).toEqual(['c', 'b']);
  });
});

describe('recorte do histórico', () => {
  const flow = (id: string, date: string, over: Partial<CapitalFlow> = {}): CapitalFlow => ({
    id,
    classe_id: 'c1',
    classe_nome: 'Classe única',
    tipo: 'aporte',
    tipo_rotulo: 'Aporte',
    canal: 'movimentacao',
    oferta: null,
    identificacao: null,
    corrige_id: null,
    corrigido_por_id: null,
    data_liquidacao: date,
    data_solicitacao: null,
    futuro: false,
    valor: 10,
    cotas: null,
    fonte: 'manual',
    nota: null,
    lancado_por: null,
    lancado_em: '2026-12-01T00:00:00Z',
    anulado_em: null,
    motivo_da_anulacao: null,
    ...over,
  });
  const flows = [
    flow('a', '2026-12-10'),
    flow('b', '2026-11-20', { tipo: 'resgate' }),
    flow('c', '2026-10-01'),
    flow('d', '2025-06-01'),
    flow('e', '2026-12-09', { anulado_em: '2026-12-10T10:00:00Z' }),
  ];
  const ids = (list: CapitalFlow[]) => list.map((f) => f.id);

  it('o padrão mostra os últimos 30 dias, sem os excluídos', () => {
    expect(ids(filterHistory(flows, DEFAULT_HISTORY_FILTER, TODAY))).toEqual(['a', 'b']);
  });

  it('o período alcança 90 dias, o ano ou tudo', () => {
    const at = (period: 'ano' | '90d' | 'tudo') =>
      ids(filterHistory(flows, { ...DEFAULT_HISTORY_FILTER, period }, TODAY));
    expect(at('90d')).toEqual(['a', 'b', 'c']);
    expect(at('ano')).toEqual(['a', 'b', 'c']);
    expect(at('tudo')).toEqual(['a', 'b', 'c', 'd']);
    expect(periodStart('ano', TODAY)).toBe('2026-01-01');
    expect(periodStart('tudo', TODAY)).toBeNull();
  });

  it('filtra por tipo e mostra os excluídos quando pedido', () => {
    const resgates = filterHistory(flows, { ...DEFAULT_HISTORY_FILTER, kind: 'resgate' }, TODAY);
    expect(ids(resgates)).toEqual(['b']);
    const todos = filterHistory(flows, { ...DEFAULT_HISTORY_FILTER, withRemoved: true }, TODAY);
    expect(ids(todos)).toEqual(['a', 'b', 'e']);
  });
});

describe('correção a partir da ficha', () => {
  const flow = {
    id: 'f1',
    classe_id: 'c1',
    classe_nome: 'Classe única',
    tipo: 'resgate',
    tipo_rotulo: 'Resgate',
    canal: 'movimentacao',
    oferta: null,
    identificacao: 'Cotista X',
    corrige_id: null,
    corrigido_por_id: null,
    data_liquidacao: '2026-12-20',
    data_solicitacao: '2026-12-10',
    futuro: true,
    valor: 1500000.5,
    cotas: null,
    fonte: 'manual',
    nota: null,
    lancado_por: null,
    lancado_em: '2026-12-10T12:00:00Z',
    anulado_em: null,
    motivo_da_anulacao: null,
  };

  it('o formulário nasce do lançamento, com o valor em pt-BR', () => {
    expect(flowToForm(flow)).toEqual({
      classId: 'c1',
      requestDate: '2026-12-10',
      settlementDate: '2026-12-20',
      amount: '1500000,5',
      quotas: '',
      offering: '',
      label: 'Cotista X',
      note: '',
    });
  });

  it('a correção leva o motivo, sem o tipo, e exige o motivo', () => {
    const form = { ...flowToForm(flow), amount: '2.000.000,00' };
    const ok = buildCorrectionBody('resgate', form, openRules, TODAY, ' valor errado ');
    expect(ok.ok && ok.body).toEqual({
      classe_id: 'c1',
      data_liquidacao: '2026-12-20',
      data_solicitacao: '2026-12-10',
      valor: 2000000,
      cotas: null,
      oferta: null,
      identificacao: 'Cotista X',
      nota: null,
      motivo: 'valor errado',
    });
    const noReason = buildCorrectionBody('resgate', form, openRules, TODAY, '  ');
    expect(noReason).toEqual({ ok: false, message: expect.stringContaining('motivo') });
  });

  it('repete as conferências de lançar (resgate sem solicitação)', () => {
    const form = { ...flowToForm(flow), requestDate: '' };
    const result = buildCorrectionBody('resgate', form, openRules, TODAY, 'ajuste de data');
    expect(result).toEqual({ ok: false, message: expect.stringContaining('solicitação') });
  });

  it('a situação: ativo, a liquidar, corrigido ou excluído', () => {
    expect(flowStatus({ ...flow, futuro: false })).toBe('ativo');
    expect(flowStatus(flow)).toBe('a_liquidar');
    expect(flowStatus({ ...flow, anulado_em: '2026-12-11T00:00:00Z' })).toBe('excluido');
    expect(
      flowStatus({ ...flow, anulado_em: '2026-12-11T00:00:00Z', corrigido_por_id: 'f2' })
    ).toBe('corrigido');
  });
});
