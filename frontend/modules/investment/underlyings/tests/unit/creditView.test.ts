import { describe, expect, it } from 'vitest';

import type { CreditRow } from '../../schemas/credit.schemas';
import {
  APPROVAL_REQUIRED_KINDS,
  attentionOf,
  creditSubTabs,
  defaultCreditSubTab,
  EXECUTION_STAGE_OPTIONS,
  fieldLabel,
  filterCredits,
  formatDecision,
  formatIssuedMonth,
  formatPoints,
  isCreditSubTab,
  isCreditTab,
  parseDecimal,
  pendencyLabel,
  vehiclesOf,
} from '../../utils/creditView';

const row = (over: Partial<CreditRow> & { id: string }): CreditRow => ({
  nome: over.id,
  codigos: { cetip: null, servicer: over.id },
  veiculo: { id: 'v', nome: 'FIDC A', fundo_id: null, fundo_nome: null },
  data_base: '2026-07-31',
  fonte: 'sistema_anterior',
  devedor: 'DEVEDOR 01',
  saldo_devedor: 1000,
  valor_garantia: 2000,
  valor_inadimplente: null,
  dias_atraso: 0,
  parcelas_pagas: 3,
  parcelas_total: 12,
  taxa: null,
  indexador: null,
  duration: null,
  vencimento: null,
  emissao: null,
  amortizacao: null,
  campos_corrigidos: [],
  execucao: {
    ciclo: 'none',
    ciclo_rotulo: 'Sem execução',
    etapa: null,
    etapa_rotulo: 'Sem execução',
    dias_na_etapa: null,
    meta_dias: null,
    dias_acima_da_meta: null,
    fora_do_fluxo: null,
  },
  confirmada_no_arquivo_mais_recente: true,
  avaliacao: null,
  ...over,
});

describe('abas do lastro', () => {
  it('só as abas com conteúdo existem: Resultados e as sub-abas sem dado ficam de fora', () => {
    expect(isCreditTab('panorama')).toBe(true);
    expect(isCreditTab('risco')).toBe(true);
    expect(isCreditTab('resultados')).toBe(false);
  });

  it('o risco tem as três sub-abas na ordem do mapa, e a carteira, o extrato do colateral e "quem carrega"', () => {
    expect(creditSubTabs('risco')).toEqual([
      'inadimplencia-e-pdd',
      'simulador-de-pdd',
      'execucao-9514',
    ]);
    expect(creditSubTabs('carteira')).toEqual(['extrato-do-colateral', 'quem-carrega']);
    expect(defaultCreditSubTab('carteira')).toBe('extrato-do-colateral');
    expect(creditSubTabs('panorama')).toEqual([]);
    expect(defaultCreditSubTab('risco')).toBe('inadimplencia-e-pdd');
  });

  it('sub-aba de outra aba não vale', () => {
    expect(isCreditSubTab('risco', 'quem-carrega')).toBe(false);
    expect(isCreditSubTab('carteira', 'quem-carrega')).toBe(true);
    expect(isCreditSubTab('risco', undefined)).toBe(false);
  });
});

describe('entrada do analista', () => {
  it('lê número em pt-BR e en; vazio e lixo viram nulo, nunca zero', () => {
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('1,35')).toBe(1.35);
    expect(parseDecimal('1234.5')).toBe(1234.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('  ')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });

  it('a decisão em texto curto: sem decisão, sim/não, número e nota qualitativa', () => {
    expect(formatDecision(null)).toBe('Sem decisão');
    expect(formatDecision(undefined)).toBe('Sem decisão');
    expect(formatDecision(true)).toBe('Sim');
    expect(formatDecision(false)).toBe('Não');
    expect(formatDecision(1.35)).toBe('1,35');
    expect(formatDecision('BB')).toBe('BB');
    expect(formatDecision({ score: 80 })).toBe('80');
  });

  it('as decisões que mudam o que se publica são as mesmas do backend', () => {
    expect(APPROVAL_REQUIRED_KINDS).toEqual([
      'committee_rating',
      'manual_eligibility',
      'declared_default',
      'in_recovery',
    ]);
    expect(EXECUTION_STAGE_OPTIONS.map((s) => s.id)).toEqual([
      'docs',
      'notificacao',
      'consolidacao',
      'leiloeiro',
      'leilao1',
      'leilao2',
      'estoque',
      'judicial',
      'negociacao',
    ]);
  });
});

describe('formatação', () => {
  it('percentual em pontos, vazio é "—" e nunca zero', () => {
    expect(formatPoints(55.25)).toBe('55,25%');
    expect(formatPoints(null)).toBe('—');
    expect(formatPoints(0)).toBe('0,00%');
  });

  it('o mês de emissão vira MM/AAAA, e o que não tem a forma volta como veio', () => {
    expect(formatIssuedMonth('2022-05')).toBe('05/2022');
    expect(formatIssuedMonth('mai/22')).toBe('mai/22');
    expect(formatIssuedMonth(null)).toBeNull();
  });

  it('rótulos dos campos e das pendências, e o código cru quando não conhece', () => {
    expect(fieldLabel('daysPastDue')).toBe('Dias de atraso');
    expect(fieldLabel('outroCampo')).toBe('outroCampo');
    expect(pendencyLabel('cci_ausente_no_arquivo')).toBe('Sumiu do arquivo da servicer');
    expect(pendencyLabel('novo')).toBe('novo');
  });
});

describe('o que olhar numa CCI', () => {
  it('uma CCI sem nenhum problema não tem aviso', () => {
    expect(attentionOf(row({ id: 'a' }))).toEqual([]);
  });

  it('diz o que não fecha: sem confirmar, sem garantia, parcelas, execução sem marco', () => {
    const messages = attentionOf(
      row({
        id: 'a',
        confirmada_no_arquivo_mais_recente: false,
        valor_garantia: null,
        parcelas_pagas: 132,
        parcelas_total: 120,
        execucao: {
          ciclo: 'ordinary',
          ciclo_rotulo: 'Execução extrajudicial',
          etapa: 'notificacao',
          etapa_rotulo: 'Notificação',
          dias_na_etapa: null,
          meta_dias: 30,
          dias_acima_da_meta: null,
          fora_do_fluxo: null,
        },
      })
    );
    expect(messages).toHaveLength(4);
    expect(messages.join(' ')).toMatch(/sem confirmar/);
    expect(messages.join(' ')).toMatch(/LTV não se calcula/);
    expect(messages.join(' ')).toMatch(/132 parcelas pagas de 120/);
    expect(messages.join(' ')).toMatch(/dias na etapa são desconhecidos/);
  });
});

describe('busca e filtro', () => {
  const rows = [
    row({ id: 'CCI-HB-1', devedor: 'José da Silva' }),
    row({
      id: 'CCI-WH-2',
      devedor: 'OUTRO',
      veiculo: { id: 'w', nome: 'FIM B', fundo_id: null, fundo_nome: null },
    }),
    row({
      id: 'CCI-HB-3',
      devedor: null,
      veiculo: null,
      codigos: { cetip: '22C00048306', servicer: null },
    }),
  ];

  it('acha por nome, código ou devedor, sem acento nem caixa', () => {
    expect(filterCredits(rows, { search: 'jose', vehicle: null }).map((r) => r.id)).toEqual([
      'CCI-HB-1',
    ]);
    expect(filterCredits(rows, { search: '22c0004', vehicle: null }).map((r) => r.id)).toEqual([
      'CCI-HB-3',
    ]);
    expect(filterCredits(rows, { search: 'cci-wh', vehicle: null })).toHaveLength(1);
  });

  it('filtra por veículo e combina com a busca', () => {
    expect(filterCredits(rows, { search: '', vehicle: 'FIM B' }).map((r) => r.id)).toEqual([
      'CCI-WH-2',
    ]);
    expect(filterCredits(rows, { search: 'hb', vehicle: 'FIM B' })).toEqual([]);
  });

  it('sem busca nem veículo, devolve tudo', () => {
    expect(filterCredits(rows, { search: '  ', vehicle: null })).toHaveLength(3);
  });

  it('lista os veículos do maior saldo para o menor, sem contar quem não tem veículo', () => {
    const list = [
      row({ id: 'a', saldo_devedor: 10 }),
      row({
        id: 'b',
        saldo_devedor: 500,
        veiculo: { id: 'w', nome: 'GRANDE', fundo_id: null, fundo_nome: null },
      }),
      row({ id: 'c', veiculo: null }),
    ];
    expect(vehiclesOf(list)).toEqual([
      { name: 'GRANDE', count: 1 },
      { name: 'FIDC A', count: 1 },
    ]);
  });
});
