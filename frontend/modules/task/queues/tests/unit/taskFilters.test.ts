import { describe, expect, it } from 'vitest';

import type { QueueItem } from '../../schemas/queue.schemas';
import {
  countActiveFilters,
  EMPTY_TASK_FILTERS,
  filterTasks,
  matchesSearch,
  NO_AREA,
  NO_MANAGER,
  parseTaskFilters,
  taskCodeLabel,
  taskFilterOptions,
  withTaskFilters,
} from '../../utils/taskFilters';

function item(over: Partial<QueueItem> & { codigo: number }): QueueItem {
  return {
    id: `id-${over.codigo}`,
    origem: 'pessoa',
    tipo: 'atividade',
    titulo: `Tarefa ${over.codigo}`,
    descricao: null,
    area: 'backoffice',
    area_nome: 'Backoffice',
    qtd_documentos: 0,
    responsavel: null,
    situacao: 'em_andamento',
    prioridade: 'media',
    prazo: null,
    atrasado: false,
    faixa_prazo: 'sem_prazo',
    na_fila_desde: null,
    puxado_em: null,
    espera_dias: null,
    assunto: { tipo: null, id: null, rotulo: null },
    fundo_id: null,
    gestora: null,
    detalhes: {},
    onde_resolver: null,
    recorrencia: null,
    criado_por: null,
    criado_em: '2026-11-27T10:00:00.000Z',
    fechado_em: null,
    ...over,
  };
}

const items = [
  item({
    codigo: 1,
    titulo: 'Conferir o arquivo da servicer',
    origem: 'cadastro',
    prioridade: 'alta',
  }),
  item({
    codigo: 12,
    titulo: 'Revisar a política de liquidez',
    area: 'gestao',
    area_nome: 'Gestão',
    faixa_prazo: 'atrasado',
    atrasado: true,
    situacao: 'aguardando_terceiro',
  }),
  item({ codigo: 120, titulo: 'Fechar o mês', area: null, area_nome: null, prioridade: 'urgente' }),
  item({
    codigo: 121,
    titulo: 'Ação de custódia',
    assunto: { tipo: 'fundo', id: 'f1', rotulo: 'FII HIGH' },
    faixa_prazo: 'hoje',
  }),
];

const ids = (list: QueueItem[]) => list.map((i) => i.codigo);

describe('código da tarefa', () => {
  it('aparece só como número, sem o #', () => {
    expect(taskCodeLabel(123)).toBe('123');
    expect(taskCodeLabel(7)).toBe('7');
  });
});

describe('busca por texto', () => {
  it('sem texto, traz tudo', () => {
    expect(ids(filterTasks(items, EMPTY_TASK_FILTERS))).toEqual([1, 12, 120, 121]);
    expect(matchesSearch(items[0] as QueueItem, '   ')).toBe(true);
  });

  it('ignora acento e maiúscula e olha o título e o assunto', () => {
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: 'ACAO' }))).toEqual([121]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: 'servicer' }))).toEqual([1]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: 'fii high' }))).toEqual([121]);
  });

  it('o número casa o código exato, e não o que só o contém (12 não traz o 120)', () => {
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: '12' }))).toEqual([12]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: '120' }))).toEqual([120]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: '999' }))).toEqual([]);
  });

  it('o número também casa o texto que o contém, além do código', () => {
    const withDigits = [...items, item({ codigo: 300, titulo: 'Conferir 12 contratos' })];
    expect(ids(filterTasks(withDigits, { ...EMPTY_TASK_FILTERS, q: '12' }))).toEqual([12, 300]);
  });

  it('com # na frente, casa só o código exato', () => {
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: '#12' }))).toEqual([12]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: '#120' }))).toEqual([120]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, q: '#999' }))).toEqual([]);
  });
});

describe('filtros de escolha', () => {
  it('cada filtro restringe pelo campo dele', () => {
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, prioridade: 'alta' }))).toEqual([1]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, origem: 'cadastro' }))).toEqual([1]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, fila: 'gestao' }))).toEqual([12]);
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, prazo: 'atrasado' }))).toEqual([12]);
    expect(
      ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, situacao: 'aguardando_terceiro' }))
    ).toEqual([12]);
  });

  it('"sem área" pega a tarefa que não tem', () => {
    expect(ids(filterTasks(items, { ...EMPTY_TASK_FILTERS, fila: NO_AREA }))).toEqual([120]);
  });

  it('os filtros se somam: só passa quem atende a todos', () => {
    const both = { ...EMPTY_TASK_FILTERS, prioridade: 'media', fila: 'backoffice', q: 'custódia' };
    expect(ids(filterTasks(items, both))).toEqual([121]);
    expect(ids(filterTasks(items, { ...both, prioridade: 'urgente' }))).toEqual([]);
  });
});

describe('opções dos filtros', () => {
  const options = taskFilterOptions(items, EMPTY_TASK_FILTERS);

  it('prioridade e prazo são sempre as mesmas', () => {
    expect(options.prioridade.map((o) => o.id)).toEqual(['urgente', 'alta', 'media', 'baixa']);
    expect(options.prazo.map((o) => o.id)).toEqual([
      'atrasado',
      'hoje',
      'proximos_dias',
      'depois',
      'sem_prazo',
    ]);
  });

  it('origem, área e situação são só as que existem, com os nomes', () => {
    expect(options.origem.map((o) => o.label)).toEqual(['Atividade', 'Cadastro']);
    expect(options.fila.map((o) => o.label)).toEqual(['Backoffice', 'Gestão', 'Sem área']);
    expect(options.situacao.map((o) => o.label)).toEqual(['Aguardando terceiro', 'Em andamento']);
  });

  it('o filtro já ligado continua na lista, mesmo sem item com ele', () => {
    const kept = taskFilterOptions([item({ codigo: 1 })], {
      ...EMPTY_TASK_FILTERS,
      origem: 'agenda',
    });
    expect(kept.origem.map((o) => o.id)).toContain('agenda');
  });
});

describe('gestora da tarefa', () => {
  const alfa = { cnpj: '11111111000111', nome: 'Alfa Gestora' };
  const beta = { cnpj: '22222222000122', nome: 'Beta Gestora' };
  const byManager = [
    item({ codigo: 1, fundo_id: 'f1', gestora: alfa }),
    item({ codigo: 2, fundo_id: 'f2', gestora: beta }),
    item({ codigo: 3, fundo_id: 'f3', gestora: alfa }),
    item({ codigo: 4 }),
  ];

  it('filtra pelo CNPJ da gestora', () => {
    expect(ids(filterTasks(byManager, { ...EMPTY_TASK_FILTERS, gestora: alfa.cnpj }))).toEqual([
      1, 3,
    ]);
  });

  it('"sem gestora" pega a tarefa que não é de fundo nenhum', () => {
    expect(ids(filterTasks(byManager, { ...EMPTY_TASK_FILTERS, gestora: NO_MANAGER }))).toEqual([
      4,
    ]);
  });

  it('oferece só as gestoras que existem nos itens, com o nome, e "sem gestora" quando há', () => {
    const { gestora } = taskFilterOptions(byManager, EMPTY_TASK_FILTERS);
    expect(gestora).toEqual([
      { id: alfa.cnpj, label: 'Alfa Gestora' },
      { id: beta.cnpj, label: 'Beta Gestora' },
      { id: NO_MANAGER, label: 'Sem gestora' },
    ]);
  });

  it('a gestora escolhida vai e volta pela URL', () => {
    const url = withTaskFilters(new URLSearchParams(), { gestora: alfa.cnpj });
    expect(url.toString()).toBe(`gestora=${alfa.cnpj}`);
    expect(parseTaskFilters(url).gestora).toBe(alfa.cnpj);
  });
});

describe('filtros na URL', () => {
  it('lê só valor de formato válido; o resto vira vazio', () => {
    const params = new URLSearchParams(
      'prioridade=alta&origem=Cadastro!&fila=gestao&mesa=real-estate'
    );
    const parsed = parseTaskFilters(params, 'abc');
    expect(parsed).toMatchObject({
      q: 'abc',
      prioridade: 'alta',
      origem: '',
      fila: 'gestao',
    });
    // Link antigo com ?mesa= não quebra: o parâmetro é ignorado.
    expect(parsed).not.toHaveProperty('mesa');
  });

  it('troca os filtros sem mexer no resto da URL', () => {
    const next = withTaskFilters(
      new URLSearchParams('modo=quadro&visao=fechados&prioridade=alta'),
      {
        prioridade: '',
        prazo: 'atrasado',
      }
    );
    expect(next.toString()).toBe('modo=quadro&visao=fechados&prazo=atrasado');
  });

  it('conta os filtros ligados, com a busca', () => {
    expect(countActiveFilters(EMPTY_TASK_FILTERS)).toBe(0);
    expect(countActiveFilters({ ...EMPTY_TASK_FILTERS, q: ' ', prioridade: 'alta' })).toBe(1);
    expect(
      countActiveFilters({ ...EMPTY_TASK_FILTERS, q: 'x', prioridade: 'alta', fila: 'gestao' })
    ).toBe(3);
  });
});
