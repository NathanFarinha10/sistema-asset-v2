import { describe, expect, it } from 'vitest';

import type { RealEstateProperty } from '../../schemas/realEstate.schemas';
import {
  advanceTarget,
  eventSummary,
  filterProperties,
  isOpenProposal,
  isReversible,
  monthLabel,
  parseLedgerForm,
  parseMoney,
  parsePremisesForm,
  registrationLabel,
  STATE_LABELS,
  type LedgerForm,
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
  vendido_por: null,
  estado_manual: null,
  propostas_abertas: 0,
  venda: null,
  locacao: null,
  dias_em_estoque: null,
  lucro_projetado: null,
  carrego_mensal: 0,
  debitos_em_aberto: 0,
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
    property({ nome: 'Bella Aurora 1403', estado: 'vendido', vendido_por: 'saida_da_carteira' }),
    property({
      nome: 'Imóvel - Brookfield Towers',
      empreendimento: null,
      fundo_nome: 'FII BTOWERS',
      estado: 'em_negociacao',
    }),
  ];

  it('filtra pelo estado comercial', () => {
    expect(filterProperties(rows, 'vendido', '').map((r) => r.nome)).toEqual(['Bella Aurora 1403']);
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

describe('ficha financeira na tela', () => {
  const full = {
    data_aquisicao: '2023-12-01',
    valor_aquisicao: '500.000,00',
    preco_pedido: '500000',
    comissao_pct: '6',
    data_estoque: '',
    retomado: '',
  };

  it('os rótulos dos estados são os da operação', () => {
    expect(STATE_LABELS.vendido).toBe('Vendido');
    expect(STATE_LABELS.alugado).toBe('Alugado');
    expect(STATE_LABELS.disponivel).toBe('Disponível');
  });

  it('as premissas vão só com o que foi preenchido: campo vazio nunca apaga', () => {
    expect(parsePremisesForm(full, '2026-12-12')).toEqual({
      ok: true,
      value: {
        data_aquisicao: '2023-12-01',
        valor_aquisicao: 500000,
        preco_pedido: 500000,
        comissao_pct: 6,
      },
    });
  });

  it.each([
    [{}, 'ao menos uma premissa'],
    [{ valor_mercado: 'abc' }, 'números'],
    [{ valor_mercado: '-1' }, 'números'],
    [{ comissao_pct: '120' }, 'de 0 a 100'],
    [{ data_aquisicao: '2027-01-01' }, 'futuras'],
  ])('recusa %j', (change, message) => {
    const result = parsePremisesForm(change, '2026-12-12');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(message);
  });

  it('a locação, a despesa recorrente e o débito aparecem na linha do tempo e se estornam', () => {
    expect(eventSummary('locacao', { inquilino: 'Ana', aluguel: 2500 }, money)).toBe(
      'Ana · R$ 2500 por mês'
    );
    expect(
      eventSummary(
        'despesa_recorrente',
        { descricao: 'IPTU', valor: 2400, periodicidade: 'anual' },
        money
      )
    ).toBe('IPTU · R$ 2400 · anual');
    expect(
      eventSummary('debito', { descricao: 'IPTU 2025', valor: 3000, situacao: 'judicial' }, money)
    ).toBe('IPTU 2025 · R$ 3000 · Judicial');
    expect(eventSummary('premissas', { valor_aquisicao: 1, comissao_pct: 6 }, money)).toBe(
      'valor de aquisição, comissão'
    );
    for (const kind of [
      'locacao',
      'fim_locacao',
      'premissas',
      'despesa_recorrente',
      'debito',
      'parcela',
    ]) {
      expect(isReversible(kind)).toBe(true);
    }
  });

  it('o plano de parcelas mostra quantidade e periodicidade; parcela única, só o valor', () => {
    expect(
      eventSummary(
        'parcela',
        { descricao: 'Financiamento', valor: 1500, quantidade: 36, periodicidade: 'mensal' },
        money
      )
    ).toBe('Financiamento · 36 × R$ 1500 · mensal');
    expect(eventSummary('parcela', { descricao: 'Sinal', valor: 1500 }, money)).toBe(
      'Sinal · R$ 1500'
    );
  });

  it('a demanda judicial e a mudança de situação aparecem na linha do tempo e se estornam', () => {
    expect(
      eventSummary(
        'demanda_judicial',
        {
          tipo: 'execucao',
          descricao: 'Título extrajudicial',
          papel: 'autor',
          numero: '0001234-56.2026.8.09.0000',
          valor_da_causa: 250000,
        },
        money
      )
    ).toBe(
      'Execução · Título extrajudicial · Autor · 0001234-56.2026.8.09.0000 · causa de R$ 250000'
    );
    expect(eventSummary('demanda_situacao', { situacao: 'em_recurso' }, money)).toBe('Em recurso');
    expect(isReversible('demanda_judicial')).toBe(true);
    expect(isReversible('demanda_situacao')).toBe(true);
  });

  it('o que a carteira conta entra na linha do tempo, mas não se estorna', () => {
    expect(eventSummary('carteira_primeira', { valor: 480000 }, money)).toBe('R$ 480000');
    expect(isReversible('carteira_primeira')).toBe(false);
    expect(isReversible('carteira_ultima')).toBe(false);
  });

  it('o status definido à mão aparece na linha do tempo com a justificativa e se estorna', () => {
    expect(
      eventSummary(
        'estado_manual',
        { estado: 'alugado', justificativa: 'contrato fora do sistema' },
        money
      )
    ).toBe('Alugado · contrato fora do sistema');
    expect(isReversible('estado_manual')).toBe(true);
  });

  it('a anotação mostra o tipo', () => {
    expect(eventSummary('anotacao', { tipo: 'juridico', texto: 'ação' }, money)).toBe(
      'Jurídico · ação'
    );
  });
});

describe('despesas do imóvel', () => {
  const form = (over: Partial<LedgerForm> = {}): LedgerForm => ({
    tipo: 'despesa',
    categoria: ' Condomínio ',
    descricao: ' Condomínio de setembro ',
    valor: '1.250,50',
    data: '2026-09-10',
    nota: '',
    ...over,
  });

  it('o formulário vira o corpo da API, com o texto aparado e o vazio em nulo', () => {
    expect(parseLedgerForm(form(), '2026-12-10')).toEqual({
      ok: true,
      value: {
        tipo: 'despesa',
        categoria: 'Condomínio',
        descricao: 'Condomínio de setembro',
        valor: 1250.5,
        data: '2026-09-10',
        nota: null,
      },
    });
  });

  it.each([
    [{ descricao: '  ' }, 'Descreva o lançamento.'],
    [{ valor: '' }, 'maior que zero'],
    [{ valor: 'abc' }, 'maior que zero'],
    [{ valor: '-5' }, 'maior que zero'],
    [{ valor: '0' }, 'maior que zero'],
    [{ data: '' }, 'data em que o valor'],
    [{ data: '2026-12-11' }, 'não pode ser futura'],
  ])('recusa %j', (change, message) => {
    const result = parseLedgerForm(form(change), '2026-12-10');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(message);
  });

  it('a data de hoje vale', () => {
    expect(parseLedgerForm(form({ data: '2026-12-10' }), '2026-12-10').ok).toBe(true);
  });

  it('o lançamento aparece na linha do tempo e se estorna', () => {
    expect(
      eventSummary('lancamento', { tipo: 'custo', descricao: 'ITBI', valor: 5000 }, money)
    ).toBe('Custo · ITBI · R$ 5000');
    expect(isReversible('lancamento')).toBe(true);
  });

  it('lê o mês como mm/aaaa', () => {
    expect(monthLabel('2026-09')).toBe('09/2026');
  });
});
