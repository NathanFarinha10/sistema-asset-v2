import { describe, expect, it } from 'vitest';

import { toCsv } from '@/shared/lib/exportCsv';

import type { PartyItem } from '../../schemas/relation.schemas';
import {
  EMPTY_FILTERS,
  filterParties,
  groupByStage,
  hasActiveFilters,
  inFunnel,
  PARTY_CSV_COLUMNS,
  parseRelationState,
  RELATION_TABS,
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
  cadastro: null,
  no_cadastro_desde: null,
  situacao: null,
  situacao_nome: null,
  motivo_inativacao: null,
  contatos: 0,
  responsavel: null,
  ultima_interacao: null,
  motivo_perda: null,
  atualizado_em: '2026-12-09T12:00:00.000Z',
  ...over,
});

describe('estado da URL', () => {
  it('a aba padrão é o painel e uma aba desconhecida cai nele', () => {
    expect(parseRelationState(new URLSearchParams('')).tab).toBe('painel');
    expect(parseRelationState(new URLSearchParams('aba=xyz')).tab).toBe('painel');
  });

  it('as abas são o painel, a prospecção e os dois cadastros', () => {
    expect(RELATION_TABS.map((t) => t.label)).toEqual([
      'Painel',
      'Prospecção',
      'Cadastro de Parceiros',
      'Cadastro de Investidores',
    ]);
    expect(parseRelationState(new URLSearchParams('aba=parceiros')).tab).toBe('parceiros');
    expect(parseRelationState(new URLSearchParams('aba=investidores')).tab).toBe('investidores');
  });

  it('as abas que saíram (tarefas, negócios e o cadastro único) caem no painel', () => {
    for (const aba of ['tarefas', 'negocios', 'cadastro']) {
      expect(parseRelationState(new URLSearchParams(`aba=${aba}`)).tab).toBe('painel');
    }
  });

  it('só aceita uuid como relação aberta', () => {
    expect(parseRelationState(new URLSearchParams(`relacao=${ID}`)).partyId).toBe(ID);
    expect(parseRelationState(new URLSearchParams('relacao=abc')).partyId).toBeNull();
  });

  it('trocar de aba fecha a relação aberta', () => {
    const next = withRelationState(new URLSearchParams(`aba=parceiros&relacao=${ID}`), {
      tab: 'investidores',
    });
    expect(next.toString()).toBe('aba=investidores');
  });

  it('o painel é a aba sem parâmetro', () => {
    expect(
      withRelationState(new URLSearchParams('aba=parceiros'), { tab: 'painel' }).toString()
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

  it('filtra a situação no cadastro, ativo ou inativo', () => {
    const registered = [
      party({ id: 'x', nome: 'X', cadastro: 'parceiros', situacao: 'ativo' }),
      party({ id: 'y', nome: 'Y', cadastro: 'parceiros', situacao: 'inativo' }),
    ];
    expect(
      filterParties(registered, { ...EMPTY_FILTERS, situation: 'inativo' }).map((p) => p.id)
    ).toEqual(['y']);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, situation: 'ativo' })).toBe(true);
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

  it('quem entrou direto no cadastro, sem etapa, não conta como do funil', () => {
    const direct = party({ id: 'd', nome: 'D', etapa: null, etapa_nome: null, status: null });
    expect(inFunnel(direct)).toBe(false);
    expect(inFunnel(party({ id: 'e', nome: 'E' }))).toBe(true);
    const grouped = groupByStage([direct], ['inicio']);
    expect(grouped[0].items.map((p) => p.id)).toEqual(['d']);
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
        status: 'ganho',
      }),
    ]);
    const [header, line] = csv.split('\r\n');
    expect(header.startsWith('Nome;Documento;Tipo de player;Instituições')).toBe(true);
    expect(line).toContain('Seguradora Aurora;;Investidor;Seguradora, Banco');
    expect(header).not.toContain('Ticket');
    expect(line).toContain('Ganho');
  });

  it('o CSV leva o cadastro, a situação e o motivo da inativação', () => {
    const csv = toCsv(PARTY_CSV_COLUMNS, [
      party({
        id: 'a',
        nome: 'Plataforma Zênite',
        tipo_player: 'distribuidor',
        tipo_player_nome: 'Distribuidor',
        etapa: null,
        etapa_nome: null,
        status: null,
        cadastro: 'parceiros',
        no_cadastro_desde: '2026-12-01T12:00:00.000Z',
        situacao: 'inativo',
        situacao_nome: 'Inativo',
        motivo_inativacao: 'Encerrou a parceria',
      }),
    ]);
    const [header, line] = csv.split('\r\n');
    expect(header).toContain('Cadastro;Situação no cadastro;Etapa do funil');
    expect(line).toContain('Parceiros;Inativo');
    expect(line).toContain('2026-12-01');
    expect(line).toContain('Encerrou a parceria');
  });
});

describe('entradas do formulário', () => {
  it('marca e desmarca um item do catálogo', () => {
    expect(toggleId(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleId(['a', 'b'], 'a')).toEqual(['b']);
  });
});
