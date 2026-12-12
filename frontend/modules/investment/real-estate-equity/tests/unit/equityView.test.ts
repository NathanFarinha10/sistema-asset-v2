import { describe, expect, it } from 'vitest';

import type { EquityProject, Summary } from '../../schemas/equity.schemas';
import {
  emptyAllocation,
  FLOW_RUBRICS,
  flowRubricLabel,
  formatMonth,
  formatMultiple,
  formatPoints,
  formatStake,
  monthPoints,
  parseAmount,
  parseStake,
  parseTab,
  phaseLabel,
  scenarioOf,
  toBookPayload,
  visibleTabs,
} from '../../utils/equityView';

const summary: Summary = {
  meses: 129,
  inicio: '2021-12',
  fim: '2032-11',
  resultado_antes: 10_683_234.68,
  resultado_apos: 4_955_377.56,
  custo_do_financiamento: 5_727_857.12,
  capital_exigido_antes: 50_121_239.23,
  capital_exigido_apos: 26_076_972,
  mes_do_pico_antes: '2027-01',
  mes_do_pico_apos: '2027-07',
  payback_antes: '2028-05',
  payback_apos: '2029-06',
  tir_antes: 0.1254,
  tir_apos: 0.0863,
  capital_poupado: 24_044_267.23,
};

describe('formatos', () => {
  it('mês, múltiplo e pontos; vazio é "—", nunca zero', () => {
    expect(formatMonth('2029-06')).toBe('06/2029');
    expect(formatMonth(null)).toBe('—');
    expect(formatMultiple(1.3349)).toBe('1,33x');
    expect(formatMultiple(null)).toBe('—');
    expect(formatPoints(36.43)).toBe('36,4%');
    expect(formatPoints(null)).toBe('—');
  });

  it('o percentual do quadro tem até quatro casas', () => {
    expect(formatStake(0.0798)).toBe('0,0798%');
    expect(formatStake(50)).toBe('50%');
    expect(formatStake(null)).toBe('—');
  });

  it('a fase tem rótulo em português', () => {
    expect(phaseLabel('obras')).toBe('Em obras');
    expect(phaseLabel(null)).toBe('—');
    expect(phaseLabel('outra')).toBe('outra');
  });
});

describe('cenários de financiamento', () => {
  it('escolhe os números do cenário sem refazer conta', () => {
    expect(scenarioOf(summary, 'apos')).toEqual({
      result: 4_955_377.56,
      peak: 26_076_972,
      peakMonth: '2027-07',
      breakeven: '2029-06',
      irr: 0.0863,
    });
    expect(scenarioOf(summary, 'antes').peak).toBe(50_121_239.23);
  });
});

describe('séries', () => {
  it('um mês vira o dia 1 do gráfico', () => {
    expect(monthPoints([{ mes: '2026-07', v: 5 }], (r) => r.v)).toEqual([
      { data: '2026-07-01', value: 5 },
    ]);
  });
});

describe('abas do empreendimento', () => {
  const base = { socios: [], projecao: null } as unknown as EquityProject;

  it('aba sem conteúdo não aparece: sem projeção e sem quadro, só Panorama e Cadastro', () => {
    expect(visibleTabs(base).map((t) => t.id)).toEqual(['panorama', 'cadastro']);
  });

  it('com projeção e quadro, as quatro abas', () => {
    const full = {
      socios: [{ instrumento_id: null, nome: 'A', percentual: 10 }],
      projecao: { resumo: summary, pontos: [] },
    } as unknown as EquityProject;
    expect(visibleTabs(full).map((t) => t.id)).toEqual([
      'panorama',
      'carteira',
      'analise',
      'cadastro',
    ]);
    expect(parseTab('analise', full)).toBe('analise');
  });

  it('aba que o projeto não tem cai no Panorama', () => {
    expect(parseTab('resultados', base)).toBe('panorama');
    expect(parseTab('analise', base)).toBe('panorama');
    expect(parseTab(undefined, base)).toBe('panorama');
  });
});

describe('book', () => {
  const project = (id: string, label = id) => ({ id, label, detail: null });

  it('a fatia aceita vírgula e ponto decimal', () => {
    expect(parseStake('50,5')).toBe(50.5);
    expect(parseStake('50.5')).toBe(50.5);
    expect(parseStake('1.000,5')).toBe(1000.5);
    expect(parseStake('')).toBeNaN();
  });

  it('monta o que vai para a API e ignora a linha vazia', () => {
    const result = toBookPayload('  Palme Book ', ' ', [
      { project: project('a'), stake: '100' },
      { project: project('b'), stake: '50,5' },
      { project: null, stake: '' },
    ]);
    expect(result).toEqual({
      ok: true,
      payload: {
        nome: 'Palme Book',
        observacoes: null,
        alocacoes: [
          { empreendimento_id: 'a', fatia: 100 },
          { empreendimento_id: 'b', fatia: 50.5 },
        ],
      },
    });
  });

  it('book vazio é válido (um cenário ainda sem projetos)', () => {
    expect(toBookPayload('Novo', '', [])).toMatchObject({ ok: true });
  });

  it('recusa nome vazio, fatia fora de 0 a 100, empreendimento repetido e linha sem empreendimento', () => {
    expect(toBookPayload('  ', '', [])).toMatchObject({ ok: false });
    expect(toBookPayload('B', '', [{ project: project('a'), stake: '0' }])).toMatchObject({
      ok: false,
    });
    expect(toBookPayload('B', '', [{ project: project('a'), stake: '101' }])).toMatchObject({
      ok: false,
    });
    expect(
      toBookPayload('B', '', [
        { project: project('a', 'Santuá'), stake: '50' },
        { project: project('a', 'Santuá'), stake: '50' },
      ])
    ).toMatchObject({ ok: false, message: expect.stringContaining('Santuá') });
    expect(toBookPayload('B', '', [{ project: null, stake: '50' }])).toMatchObject({ ok: false });
  });

  it('a linha nova parte de 100%', () => {
    expect(emptyAllocation()).toEqual({ project: null, stake: '100' });
  });
});

describe('ajuste do analista sobre o fluxo', () => {
  it('lê o valor digitado em formato brasileiro ou simples, com sinal e moeda', () => {
    expect(parseAmount('1.250.000,50')).toBe(1250000.5);
    expect(parseAmount('-1.250.000')).toBe(-1250000);
    expect(parseAmount('1250000.5')).toBe(1250000.5);
    expect(parseAmount('R$ 800,00')).toBe(800);
    expect(parseAmount('-0,5')).toBe(-0.5);
  });

  it('valor vazio ou ilegível não vira número', () => {
    expect(parseAmount('')).toBeNaN();
    expect(parseAmount('-')).toBeNaN();
    expect(parseAmount('abc')).toBeNaN();
  });

  it('são as 25 rubricas da planilha, sem repetição, cada uma com rótulo', () => {
    const ids = FLOW_RUBRICS.map((rubric) => rubric.id);
    expect(new Set(ids).size).toBe(25);
    expect(flowRubricLabel('custo_obra')).toBe('Custo de obra');
    expect(flowRubricLabel('desconhecida')).toBe('desconhecida');
  });
});
