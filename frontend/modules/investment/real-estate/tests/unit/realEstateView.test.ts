import { describe, expect, it } from 'vitest';

import type { RealEstateProperty } from '../../schemas/realEstate.schemas';
import {
  advanceTarget,
  eventSummary,
  filterProperties,
  isOpenProposal,
  isReversible,
  parseMoney,
  registrationLabel,
} from '../../utils/realEstateView';

const property = (over: Partial<RealEstateProperty> & { nome: string }): RealEstateProperty => ({
  id: over.nome,
  empreendimento: 'Bella',
  torre: 'Aurora',
  unidade: null,
  matricula: null,
  cartorio: null,
  situacao: 'na_carteira',
  estado: 'disponivel',
  propostas_abertas: 0,
  venda: null,
  motivo_do_bloqueio: null,
  fundo_id: null,
  fundo_nome: 'FII HGI ATIV',
  primeira_carteira: null,
  valor_inicial: null,
  ultima_carteira: null,
  valor_atual: null,
  variacao: null,
  variacao_pct: null,
  ...over,
});

const money = (value: number) => `R$ ${value}`;

describe('estoque de imóveis', () => {
  const rows = [
    property({ nome: 'Bella Aurora 101', matricula: '29520' }),
    property({ nome: 'Bella Aurora 1403', estado: 'fora_da_carteira' }),
    property({
      nome: 'Imóvel - Brookfield Towers',
      empreendimento: null,
      fundo_nome: 'FII BTOWERS',
      estado: 'em_negociacao',
    }),
  ];

  it('filtra pelo estado comercial', () => {
    expect(filterProperties(rows, 'fora_da_carteira', '').map((r) => r.nome)).toEqual([
      'Bella Aurora 1403',
    ]);
    expect(filterProperties(rows, 'em_negociacao', '')).toHaveLength(1);
    expect(filterProperties(rows, 'todos', '')).toHaveLength(3);
  });

  it('a busca acha sem acento e caixa, por nome, matrícula ou fundo', () => {
    expect(filterProperties(rows, 'todos', 'IMOVEL').map((r) => r.nome)).toEqual([
      'Imóvel - Brookfield Towers',
    ]);
    expect(filterProperties(rows, 'todos', '29520')).toHaveLength(1);
    expect(filterProperties(rows, 'todos', 'btowers')).toHaveLength(1);
  });

  it('a matrícula se lê com o ponto de milhar; sem ela, traço', () => {
    expect(registrationLabel('29520')).toBe('29.520');
    expect(registrationLabel('1')).toBe('1');
    expect(registrationLabel(null)).toBe('—');
  });
});

describe('proposta na tela', () => {
  it('avança uma etapa por vez; a venda e a recusada ficam de fora', () => {
    expect(advanceTarget('recebida')).toBe('em_analise');
    expect(advanceTarget('em_analise')).toBe('aprovada');
    expect(advanceTarget('aprovada')).toBe('contrato_assinado');
    expect(advanceTarget('contrato_assinado')).toBeNull();
    expect(advanceTarget('vendida')).toBeNull();
    expect(advanceTarget('recusada')).toBeNull();
  });

  it('em curso é a que não acabou nem venceu', () => {
    expect(isOpenProposal('em_analise', false)).toBe(true);
    expect(isOpenProposal('em_analise', true)).toBe(false);
    expect(isOpenProposal('recusada', false)).toBe(false);
    expect(isOpenProposal('vendida', false)).toBe(false);
  });

  it('o valor digitado em português vira número; vazio é nulo; lixo é NaN', () => {
    expect(parseMoney('450.000,00')).toBe(450000);
    expect(parseMoney('450000')).toBe(450000);
    expect(parseMoney('  ')).toBeNull();
    expect(Number.isNaN(parseMoney('abc'))).toBe(true);
  });
});

describe('linha do tempo', () => {
  it('resume cada fato na forma que se lê', () => {
    expect(eventSummary('proposta_criada', { cliente: 'Maria', valor: 450000 }, money)).toBe(
      'Maria · R$ 450000'
    );
    expect(eventSummary('proposta_etapa', { etapa: 'aprovada' }, money)).toBe('Aprovada');
    expect(eventSummary('proposta_recusada', { motivo: 'preço' }, money)).toBe('preço');
    expect(eventSummary('venda', { preco: null, comprador: null }, money)).toBe(
      'preço não informado'
    );
    expect(eventSummary('venda', { preco: 470000, comprador: 'Maria' }, money)).toBe(
      'R$ 470000 · Maria'
    );
    expect(eventSummary('bloqueio', { justificativa: 'ação judicial' }, money)).toBe(
      'ação judicial'
    );
    expect(eventSummary('anotacao', { texto: 'vistoria feita' }, money)).toBe('vistoria feita');
  });

  it('só se estorna venda, bloqueio, desbloqueio e anotação', () => {
    expect(isReversible('venda')).toBe(true);
    expect(isReversible('anotacao')).toBe(true);
    expect(isReversible('proposta_criada')).toBe(false);
    expect(isReversible('proposta_etapa')).toBe(false);
  });
});
