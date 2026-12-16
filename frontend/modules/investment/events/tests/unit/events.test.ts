import { describe, expect, it } from 'vitest';

import type { PreviewLine, QuotaEvent } from '../../schemas/events.schemas';
import {
  annulState,
  buildCreateBody,
  buildEditBody,
  classKey,
  classLabel,
  emptyInitial,
  editFormFor,
  eventTypeName,
  factorLabel,
  filterEvents,
  hrefWith,
  initialForm,
  metricSeal,
  numberToInput,
  originLabel,
  parseClassKey,
  parseDecimal,
  parseSituation,
  parseTypeFilter,
  previewSummary,
  sealFor,
  seriesTableRows,
  updateQuery,
  type EventForm,
} from '../../utils/events';

function makeEvent(overrides: Partial<QuotaEvent> = {}): QuotaEvent {
  return {
    id: 'e1',
    data: '2024-03-15',
    tipo: 'amortizacao',
    tipo_nome: 'Amortização',
    valor_total: 1000,
    valor_por_cota: 0.5,
    fator: null,
    nota: null,
    origem: 'manual',
    segundo_olho: true,
    pedido_por: 'Ana',
    aprovado_por: 'Bruno',
    origem_no_sistema_anterior: null,
    registrado_em: '2024-03-16T12:00:00Z',
    anulado_em: null,
    anulado_por: null,
    motivo_da_anulacao: null,
    pedido_de_anulacao_id: null,
    ...overrides,
  };
}

function makeForm(overrides: Partial<EventForm> = {}): EventForm {
  return {
    ...initialForm(emptyInitial('c1')),
    type: 'amortizacao',
    date: '2024-03-15',
    perQuota: '0,5',
    reason: 'Comunicado ao mercado de 15/03',
    ...overrides,
  };
}

const line = (overrides: Partial<PreviewLine> = {}): PreviewLine => ({
  data: '2024-03-15',
  valor_por_cota: 0.5,
  valor_total: 1000,
  cotas: 2000,
  problema: null,
  ...overrides,
});

describe('classLabel e eventTypeName', () => {
  it('junta fundo e classe com ›', () => {
    expect(classLabel('HGI ATIV', 'Sênior')).toBe('HGI ATIV › Sênior');
    expect(classLabel('HGI ATIV', null)).toBe('HGI ATIV');
  });
  it('nomeia o tipo e devolve o desconhecido como veio', () => {
    expect(eventTypeName('grupamento')).toBe('Grupamento');
    expect(eventTypeName('outro')).toBe('outro');
  });
});

describe('sealFor e metricSeal', () => {
  it('traduz o selo do catálogo; desconhecido vira nulo', () => {
    expect(sealFor('Gerencial')).toBe('managerial');
    expect(sealFor('oficial')).toBe('official');
    expect(sealFor('???')).toBeNull();
  });
  it('lê o selo da métrica ou usa o padrão', () => {
    const metrics = [{ id: 'm1', nome: 'M', definicao: 'd', selo: 'estimado' }];
    expect(metricSeal(metrics, 'm1', 'managerial')).toBe('estimated');
    expect(metricSeal(metrics, 'nada', 'managerial')).toBe('managerial');
  });
});

describe('query da URL', () => {
  it('lê tipo e situação, com padrão para valor desconhecido', () => {
    expect(parseTypeFilter('rendimento')).toBe('rendimento');
    expect(parseTypeFilter('x')).toBe('todos');
    expect(parseTypeFilter(null)).toBe('todos');
    expect(parseSituation('anulados')).toBe('anulados');
    expect(parseSituation('x')).toBe('vigentes');
  });

  it('escreve parâmetros e remove os nulos, sem perder os demais', () => {
    const context = 'data=2024-03-01&conhecido=2024-03-02';
    expect(updateQuery(context, { classe: 'c1' })).toBe(`${context}&classe=c1`);
    expect(updateQuery('classe=c1&tipo=rendimento', { classe: null, tipo: null })).toBe('');
    expect(updateQuery('tipo=rendimento', { tipo: 'grupamento' })).toBe('tipo=grupamento');
  });

  it('monta o endereço com ou sem query', () => {
    const path = '/operacao/backoffice/eventos';
    expect(hrefWith(path, 'classe=c1', { classe: null })).toBe(path);
    expect(hrefWith(path, '', { classe: 'c1' })).toBe(`${path}?classe=c1`);
  });

  it('a chave do recurso guarda o id e a versão', () => {
    expect(classKey('abc-1', 3)).toBe('class:abc-1#3');
    expect(parseClassKey(classKey('abc-1', 3))).toBe('abc-1');
    expect(parseClassKey('overview#1')).toBe('');
  });
});

describe('filterEvents', () => {
  const events = [
    makeEvent({ id: 'a' }),
    makeEvent({ id: 'b', tipo: 'rendimento', tipo_nome: 'Rendimento' }),
    makeEvent({ id: 'c', anulado_em: '2024-04-01T10:00:00Z' }),
  ];
  it('mostra só os vigentes por padrão e todos os tipos', () => {
    expect(filterEvents(events, 'todos', 'vigentes').map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('filtra por tipo e por anulados', () => {
    expect(filterEvents(events, 'rendimento', 'vigentes').map((e) => e.id)).toEqual(['b']);
    expect(filterEvents(events, 'todos', 'anulados').map((e) => e.id)).toEqual(['c']);
  });
});

describe('originLabel', () => {
  const legacy = { origem: 'sistema_anterior' } as const;

  it('sistema anterior colado à mão por alguém', () => {
    const event = makeEvent({
      ...legacy,
      origem_no_sistema_anterior: 'manual',
      pedido_por: 'Fulano',
      aprovado_por: null,
    });
    expect(originLabel(event)).toBe('Sistema anterior · colado à mão por Fulano');
  });
  it('sistema anterior vindo da memória de cálculo', () => {
    const event = makeEvent({ ...legacy, origem_no_sistema_anterior: 'memoria' });
    expect(originLabel(event)).toBe('Sistema anterior · memória de cálculo');
  });
  it('sistema anterior sem detalhe', () => {
    const event = makeEvent({ ...legacy, origem_no_sistema_anterior: null });
    expect(originLabel(event)).toBe('Sistema anterior');
  });
  it('lançado aqui, com quem pediu e quem aprovou', () => {
    const alone = makeEvent({ pedido_por: null, aprovado_por: null });
    const notApproved = makeEvent({ aprovado_por: null });
    expect(originLabel(makeEvent())).toBe('Lançado aqui por Ana, aprovado por Bruno');
    expect(originLabel(notApproved)).toBe('Lançado aqui por Ana');
    expect(originLabel(alone)).toBe('Lançado aqui');
  });
});

describe('factorLabel', () => {
  it('mostra grupamento e desdobramento como razão', () => {
    expect(factorLabel(20)).toBe('20:1 (grupamento)');
    expect(factorLabel(0.25)).toBe('1:4 (desdobramento)');
  });
  it('fator ausente ou inválido vira traço', () => {
    expect(factorLabel(null)).toBe('—');
    expect(factorLabel(0)).toBe('—');
  });
});

describe('annulState', () => {
  it('anulado, pendente, pode anular ou nada', () => {
    expect(annulState(makeEvent({ anulado_em: '2024-04-01T10:00:00Z' }), true)).toBe('annulled');
    expect(annulState(makeEvent({ pedido_de_anulacao_id: 'p1' }), true)).toBe('pending');
    expect(annulState(makeEvent(), true)).toBe('can');
    expect(annulState(makeEvent(), false)).toBe('none');
  });
});

describe('parseDecimal e numberToInput', () => {
  it('lê número brasileiro e com ponto decimal', () => {
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('0,5')).toBe(0.5);
    expect(parseDecimal('1234.56')).toBe(1234.56);
    expect(parseDecimal('R$ 2.000,00')).toBe(2000);
  });
  it('vazio ou texto vira nulo', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
  });
  it('devolve o número com vírgula e sem milhar, e volta igual', () => {
    expect(numberToInput(1234.5)).toBe('1234,5');
    expect(parseDecimal(numberToInput(0.12345678))).toBe(0.12345678);
    expect(numberToInput(null)).toBe('');
  });
});

describe('buildCreateBody', () => {
  it('monta um evento com valor por cota', () => {
    const built = buildCreateBody(makeForm(), null);
    expect(built).toEqual({
      ok: true,
      skipped: 0,
      body: {
        classe_id: 'c1',
        tipo: 'amortizacao',
        eventos: [{ data: '2024-03-15', valor_por_cota: 0.5 }],
        motivo: 'Comunicado ao mercado de 15/03',
      },
    });
  });

  it('aceita valor total e por cota juntos, e leva a nota aparada', () => {
    const form = makeForm({ totalValue: '1.000,00', note: '  parcela 3  ' });
    const built = buildCreateBody(form, null);
    expect(built.ok && built.body.eventos[0]).toEqual({
      data: '2024-03-15',
      valor_total: 1000,
      valor_por_cota: 0.5,
    });
    expect(built.ok && built.body.nota).toBe('parcela 3');
  });

  it('grupamento leva só o fator', () => {
    const built = buildCreateBody(makeForm({ type: 'grupamento', factor: '20' }), null);
    expect(built.ok && built.body.eventos).toEqual([{ data: '2024-03-15', fator: 20 }]);
  });

  it('lista colada leva só as linhas sem problema e conta as de fora', () => {
    const lines = [
      line(),
      line({ data: '2024-04-15', valor_por_cota: 0.6 }),
      line({ data: '2024-05-15', problema: 'Sem cota nesse dia' }),
    ];
    const built = buildCreateBody(makeForm({ mode: 'list', date: '', perQuota: '' }), lines);
    expect(built.ok && built.skipped).toBe(1);
    expect(built.ok && built.body.eventos).toEqual([
      { data: '2024-03-15', valor_por_cota: 0.5 },
      { data: '2024-04-15', valor_por_cota: 0.6 },
    ]);
  });

  it('lista sem conferência ou sem linha pronta não envia', () => {
    const list = makeForm({ mode: 'list' });
    expect(buildCreateBody(list, null)).toEqual({
      ok: false,
      message: 'Confira a lista antes de enviar.',
    });
    expect(buildCreateBody(list, [line({ problema: 'x' })])).toEqual({
      ok: false,
      message: 'Nenhuma linha da lista está pronta para enviar.',
    });
  });

  it('diz o primeiro problema do formulário', () => {
    const cases: [Partial<EventForm>, string][] = [
      [{ classId: '' }, 'Escolha a subclasse.'],
      [{ type: '' }, 'Escolha o tipo do evento.'],
      [{ date: '' }, 'Informe a data do evento.'],
      [{ perQuota: '' }, 'Informe o valor total ou o valor por cota.'],
      [{ perQuota: 'abc' }, 'O valor por cota não é um número.'],
      [{ perQuota: '0' }, 'O valor por cota precisa ser maior que zero.'],
      [{ type: 'grupamento', factor: '' }, 'Informe o fator do grupamento.'],
      [{ reason: 'curto' }, 'Informe a origem do evento, com pelo menos 10 caracteres.'],
    ];
    for (const [overrides, expected] of cases) {
      const built = buildCreateBody(makeForm(overrides), null);
      expect(built.ok ? null : built.message).toBe(expected);
    }
  });

  it('recusa mais de 1.000 eventos', () => {
    const many = Array.from({ length: 1001 }, () => line());
    const built = buildCreateBody(makeForm({ mode: 'list' }), many);
    expect(built).toEqual({ ok: false, message: 'No máximo 1.000 eventos por pedido.' });
  });
});

describe('previewSummary', () => {
  it('conta prontas, de fora e não lidas', () => {
    expect(previewSummary([line(), line({ problema: 'x' })], 2)).toBe(
      '1 linha pronta para enviar; 1 ficou de fora por problema; 2 não foram lidas.'
    );
    expect(previewSummary([line(), line()], 0)).toBe('2 linhas prontas para enviar.');
  });
});

describe('seriesTableRows', () => {
  const series = Array.from({ length: 500 }, (_, i) => ({ n: i }));
  it('mostra os 60 mais recentes, da mais nova à mais antiga', () => {
    const { rows, total, truncated } = seriesTableRows(series, false);
    expect(rows).toHaveLength(60);
    expect(rows[0]?.n).toBe(499);
    expect(total).toBe(500);
    expect(truncated).toBe(true);
  });
  it('"mostrar tudo" traz no máximo 400', () => {
    const { rows, truncated } = seriesTableRows(series, true);
    expect(rows).toHaveLength(400);
    expect(truncated).toBe(true);
  });
  it('série curta vem inteira, sem corte', () => {
    const { rows, truncated } = seriesTableRows(series.slice(0, 10), true);
    expect(rows).toHaveLength(10);
    expect(truncated).toBe(false);
  });
});

describe('buildEditBody', () => {
  const event = makeEvent();
  const form = (overrides: Partial<ReturnType<typeof editFormFor>> = {}) => ({
    ...editFormFor(event),
    reason: 'Valor corrigido conforme o comunicado',
    ...overrides,
  });

  it('só manda o que mudou', () => {
    const built = buildEditBody(event, form({ date: '2024-03-18' }));
    expect(built).toEqual({
      ok: true,
      body: { data: '2024-03-18', motivo: 'Valor corrigido conforme o comunicado' },
    });
  });

  it('mexeu no total: manda só o total, e a API recalcula o valor por cota', () => {
    const built = buildEditBody(event, form({ totalValue: '1.500,00' }));
    expect(built.ok && built.body.valor_total).toBe(1500);
    expect(built.ok && built.body.valor_por_cota).toBeUndefined();
  });

  it('mexeu no valor por cota: manda só ele', () => {
    const built = buildEditBody(event, form({ perQuota: '0,75' }));
    expect(built.ok && built.body.valor_por_cota).toBe(0.75);
    expect(built.ok && built.body.valor_total).toBeUndefined();
  });

  it('nota apagada vira nulo', () => {
    const withNote = makeEvent({ nota: 'comunicado' });
    const built = buildEditBody(withNote, {
      ...editFormFor(withNote),
      note: '',
      reason: 'Nota removida por engano',
    });
    expect(built.ok && built.body.nota).toBeNull();
  });

  it('grupamento edita o fator', () => {
    const split = makeEvent({
      tipo: 'grupamento',
      valor_total: null,
      valor_por_cota: null,
      fator: 20,
    });
    const built = buildEditBody(split, {
      ...editFormFor(split),
      factor: '10',
      reason: 'Fator corrigido no ato',
    });
    expect(built.ok && built.body.fator).toBe(10);
  });

  it('recusa quando nada mudou', () => {
    expect(buildEditBody(event, form())).toEqual({
      ok: false,
      message: 'Mude algum dado do evento antes de enviar.',
    });
  });

  it('recusa motivo curto', () => {
    const built = buildEditBody(event, form({ date: '2024-03-18', reason: 'curto' }));
    expect(built.ok).toBe(false);
  });
});
