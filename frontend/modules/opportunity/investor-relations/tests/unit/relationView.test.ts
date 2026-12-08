import { describe, expect, it } from 'vitest';

import { toCsv } from '@/shared/lib/exportCsv';

import type { PartyItem, RelationTask } from '../../schemas/relation.schemas';
import {
  EMPTY_FILTERS,
  filterParties,
  groupByStage,
  groupTasksByColumn,
  hasActiveFilters,
  PARTY_CSV_COLUMNS,
  parseRelationState,
  parseTicket,
  toggleId,
  withRelationState,
} from '../../utils/relationView';

const ID = '3f0c1a52-8a6e-4f1e-9a52-6f0c8f7a1111';

const party = (over: Partial<PartyItem> & { id: string; nome: string }): PartyItem => ({
  documento: null,
  tipo_player: 'investidor',
  tipo_player_nome: 'Investidor',
  instituicoes: [],
  areas: [],
  classificacao: null,
  classificacao_nome: null,
  etapa: 'inicio',
  etapa_nome: 'Início',
  status: 'aberto',
  contatos: 0,
  ticket_estimado: null,
  responsavel: null,
  ultima_interacao: null,
  tarefas_abertas: 0,
  proximo_prazo: null,
  atrasada: false,
  motivo_perda: null,
  atualizado_em: '2026-12-09T12:00:00.000Z',
  ...over,
});

describe('estado da URL', () => {
  it('a aba padrão é o painel e uma aba desconhecida cai nele', () => {
    expect(parseRelationState(new URLSearchParams('')).tab).toBe('painel');
    expect(parseRelationState(new URLSearchParams('aba=xyz')).tab).toBe('painel');
    expect(parseRelationState(new URLSearchParams('aba=tarefas')).tab).toBe('tarefas');
  });

  it('só aceita uuid como relação e tarefa abertas', () => {
    const ok = parseRelationState(new URLSearchParams(`relacao=${ID}&tarefa=${ID}`));
    expect(ok).toMatchObject({ partyId: ID, taskId: ID });
    const bad = parseRelationState(new URLSearchParams('relacao=abc&tarefa=1'));
    expect(bad).toMatchObject({ partyId: null, taskId: null });
  });

  it('trocar de aba fecha a relação, a tarefa e a oportunidade abertas', () => {
    const next = withRelationState(
      new URLSearchParams(`aba=cadastro&relacao=${ID}&oportunidade=${ID}`),
      {
        tab: 'tarefas',
      }
    );
    expect(next.toString()).toBe('aba=tarefas');
  });

  it('o painel é a aba sem parâmetro', () => {
    expect(
      withRelationState(new URLSearchParams('aba=cadastro'), { tab: 'painel' }).toString()
    ).toBe('');
  });
});

describe('filtros', () => {
  const list = [
    party({
      id: 'a',
      nome: 'Seguradora Aurora',
      instituicoes: [{ id: 'seguradora', nome: 'Seguradora' }],
      areas: [{ id: 'agro', nome: 'Agro' }],
      classificacao: 'a',
      responsavel: { id: 'u1', nome: 'Beatriz' },
    }),
    party({
      id: 'b',
      nome: 'Plataforma Zênite',
      tipo_player: 'distribuidor',
      instituicoes: [{ id: 'plataforma', nome: 'Plataforma' }],
      areas: [{ id: 'imobiliario', nome: 'Imobiliário' }],
      etapa: 'follow_up',
      status: 'aberto',
    }),
    party({ id: 'c', nome: 'Fundação Sol', status: 'perdido', etapa: 'perdida' }),
  ];

  it('sem filtro, tudo passa', () => {
    expect(filterParties(list, EMPTY_FILTERS)).toHaveLength(3);
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
  });

  it('a busca ignora acento e maiúsculas e olha o responsável', () => {
    expect(filterParties(list, { ...EMPTY_FILTERS, query: 'zenite' }).map((p) => p.id)).toEqual([
      'b',
    ]);
    expect(filterParties(list, { ...EMPTY_FILTERS, query: 'BEATRIZ' }).map((p) => p.id)).toEqual([
      'a',
    ]);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, query: 'x' })).toBe(true);
  });

  it('os filtros se combinam', () => {
    const f = { ...EMPTY_FILTERS, institution: 'plataforma', playerType: 'distribuidor' };
    expect(filterParties(list, f).map((p) => p.id)).toEqual(['b']);
    expect(filterParties(list, { ...f, area: 'agro' })).toHaveLength(0);
    expect(filterParties(list, { ...EMPTY_FILTERS, status: 'perdido' }).map((p) => p.id)).toEqual([
      'c',
    ]);
    expect(filterParties(list, { ...EMPTY_FILTERS, classification: 'a' }).map((p) => p.id)).toEqual(
      ['a']
    );
    expect(filterParties(list, { ...EMPTY_FILTERS, stage: 'follow_up' }).map((p) => p.id)).toEqual([
      'b',
    ]);
  });
});

describe('quadros', () => {
  it('agrupa por etapa, na ordem do fluxo, sem perder a etapa desconhecida', () => {
    const grouped = groupByStage(
      [
        party({ id: 'a', nome: 'A', etapa: 'follow_up' }),
        party({ id: 'b', nome: 'B', etapa: 'inicio' }),
        party({ id: 'c', nome: 'C', etapa: 'etapa_antiga' }),
      ],
      ['inicio', 'follow_up']
    );
    expect(grouped.map((g) => g.id)).toEqual(['inicio', 'follow_up']);
    expect(grouped[0].items.map((p) => p.id)).toEqual(['b', 'c']);
    expect(grouped[1].items.map((p) => p.id)).toEqual(['a']);
  });

  it('agrupa as tarefas por coluna', () => {
    const task = (id: string, coluna: string) => ({ id, coluna }) as unknown as RelationTask;
    const grouped = groupTasksByColumn(
      [task('1', 'inicio'), task('2', 'concluida')],
      ['inicio', 'concluida']
    );
    expect(grouped[0].items.map((t) => t.id)).toEqual(['1']);
    expect(grouped[1].items.map((t) => t.id)).toEqual(['2']);
  });
});

describe('exportação', () => {
  it('o CSV leva a lista filtrada, com tags unidas e status por extenso', () => {
    const csv = toCsv(PARTY_CSV_COLUMNS, [
      party({
        id: 'a',
        nome: 'Seguradora Aurora',
        instituicoes: [
          { id: 'seguradora', nome: 'Seguradora' },
          { id: 'banco', nome: 'Banco' },
        ],
        ticket_estimado: 1500000.5,
        status: 'ganho',
      }),
    ]);
    const [header, line] = csv.split('\r\n');
    expect(header.startsWith('Nome;Documento;Tipo de player;Instituições')).toBe(true);
    expect(line).toContain('Seguradora Aurora;;Investidor;Seguradora, Banco');
    expect(line).toContain('1500000,5');
    expect(line).toContain('Ganho');
  });
});

describe('entradas do formulário', () => {
  it('lê número em pt-BR e recusa texto', () => {
    expect(parseTicket('1.500.000,50')).toBe(1500000.5);
    expect(parseTicket('2.000.000')).toBe(2000000);
    expect(parseTicket('')).toBeNull();
    expect(parseTicket('abc')).toBeNull();
  });

  it('marca e desmarca um item do catálogo', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b']);
  });
});
