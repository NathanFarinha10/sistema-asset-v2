import { describe, expect, it } from 'vitest';

import { overviewResponseSchema, type RiskOverview } from '../../schemas/risk.schemas';
import {
  barWidth,
  buildEndDate,
  buildScenarioBody,
  formatPct,
  fundsInScenario,
  headlineVar,
  headlineVol,
  initialScenarioForm,
  liquidityChip,
  parseDecimal,
  parseTab,
  pickScenarioId,
  runSummary,
  shocksSummary,
  signedCurrency,
  signedPct,
  sortFunds,
  summarize,
  validateShock,
} from '../../utils/risk';

const categories = [
  { id: 'acao', nome: 'Ação' },
  { id: 'cota_fii', nome: 'Cota de FII' },
  { id: 'cdb', nome: 'CDB' },
];

function run(
  classes: { id: string; calculado: boolean; vol?: number; var95?: number }[],
  extra: Record<string, unknown> = {}
) {
  return {
    id: 'r',
    data: '2026-09-24',
    data_da_carteira: '2026-09-24',
    pl: 1000,
    resultado: {
      mercado: classes.map((item) => ({
        classe_id: item.id,
        classe: item.id.toUpperCase(),
        calculado: item.calculado,
        vol_anual_pct: item.vol ?? null,
        var_hist_95_pct: item.var95 ?? null,
      })),
      ...extra,
    },
  };
}

function stressOf(id: string, result: number | null) {
  return { cenario_id: id, cenario: id, resultado: result, resultado_pct_pl: -1 };
}

function buildOverview(): RiskOverview {
  return overviewResponseSchema.parse({
    risco: {
      fundos: [
        { fundo_id: 'f1', fundo: 'Beta', ultima_execucao: null },
        {
          fundo_id: 'f2',
          fundo: 'Alfa',
          ultima_execucao: run([{ id: 'a', calculado: true, vol: 6.7, var95: 0.16 }], {
            concentracao: { maior_emissor_pct: 19.6 },
            stress: [stressOf('c1', -500), stressOf('c2', -10)],
          }),
        },
        {
          fundo_id: 'f3',
          fundo: 'Gama',
          ultima_execucao: run(
            [
              { id: 'a', calculado: true, vol: 3, var95: 0.9 },
              { id: 'b', calculado: true, vol: 8, var95: 0.4 },
              { id: 'c', calculado: false },
            ],
            {
              concentracao: { maior_emissor_pct: 40 },
              stress: [stressOf('c1', -900), stressOf('c2', null)],
            }
          ),
        },
        { fundo_id: 'f4', fundo: 'Delta', ultima_execucao: run([{ id: 'a', calculado: false }]) },
      ],
      casa: [
        {
          cenario_id: 'c1',
          cenario: 'Crise',
          fundos: 2,
          resultado: -1400,
          resultado_pct_pl: -14.6,
        },
        { cenario_id: 'c2', cenario: 'Alta de juros', fundos: 1, resultado: -10 },
      ],
    },
  }).risco;
}

describe('formatação de percentuais', () => {
  it('usa vírgula e a quantidade de casas pedida, sem multiplicar por 100', () => {
    expect(formatPct(0.16, 2)).toBe('0,16%');
    expect(formatPct(19.6)).toBe('19,6%');
    expect(formatPct(120.5, 1)).toBe('120,5%');
  });

  it('mostra traço quando não há número', () => {
    expect(formatPct(null)).toBe('—');
    expect(formatPct(undefined, 2)).toBe('—');
  });
});

describe('sinal do resultado', () => {
  it('perda leva menos, ganho leva mais e zero fica sem sinal', () => {
    expect(signedPct(-13.7)).toBe('−13,7%');
    expect(signedPct(2, 2)).toBe('+2,00%');
    expect(signedPct(0)).toBe('0,0%');
    expect(signedPct(null)).toBe('—');
  });

  it('a moeda leva o sinal antes do símbolo', () => {
    expect(signedCurrency(-5200000).startsWith('−R$')).toBe(true);
    expect(signedCurrency(100).startsWith('+R$')).toBe(true);
    expect(signedCurrency(0).startsWith('R$')).toBe(true);
    expect(signedCurrency(undefined)).toBe('—');
  });

  it('a barra nunca passa da caixa nem fica negativa', () => {
    expect(barWidth(150)).toBe(100);
    expect(barWidth(-5)).toBe(0);
    expect(barWidth(null)).toBe(0);
    expect(barWidth(42.5)).toBe(42.5);
  });
});

describe('mercado do fundo', () => {
  const funds = buildOverview().fundos;
  const byId = (id: string) => funds.find((item) => item.fundo_id === id)?.ultima_execucao;

  it('a vol. de várias classes é a maior entre as calculadas', () => {
    expect(headlineVol(byId('f3'))).toEqual({ value: 8, classes: 2 });
    expect(headlineVol(byId('f2'))).toEqual({ value: 6.7, classes: 1 });
    expect(headlineVol(byId('f4'))).toBeNull();
    expect(headlineVol(null)).toBeNull();
  });

  it('o VaR de destaque é o maior entre as classes, com o nome da classe', () => {
    expect(headlineVar(byId('f3'))).toEqual({ value: 0.9, className: 'A' });
    expect(headlineVar(byId('f4'))).toBeNull();
  });
});

describe('ordenação de fundos', () => {
  it('maior VaR primeiro, avaliado sem VaR depois, sem avaliação por último', () => {
    const names = sortFunds(buildOverview().fundos).map((item) => item.fundo);
    expect(names).toEqual(['Gama', 'Alfa', 'Delta', 'Beta']);
  });
});

describe('resumo', () => {
  it('escolhe o maior VaR, a maior concentração e o pior cenário sem refazer conta', () => {
    const summary = summarize(buildOverview());
    expect(summary.evaluated).toBe(3);
    expect(summary.maxVar).toEqual({ value: 0.9, fund: 'Gama', className: 'A' });
    expect(summary.maxIssuer).toEqual({ value: 40, fund: 'Gama' });
    expect(summary.scenarios).toBe(2);
    expect(summary.worst).toEqual({ name: 'Crise', result: -1400, pct: -14.6 });
  });

  it('sem cenário, não há pior resultado', () => {
    const empty = overviewResponseSchema.parse({ risco: {} }).risco;
    expect(summarize(empty).worst).toBeNull();
    expect(summarize(empty).maxVar).toBeNull();
  });

  it('a frase de avaliar conta fundos, cenários e fundos sem carteira', () => {
    expect(runSummary({ avaliados: 10, sem_carteira: 0, cenarios: 2 })).toBe(
      '10 fundos avaliados, 2 cenários usados.'
    );
    expect(runSummary({ avaliados: 9, sem_carteira: 1, cenarios: 2 })).toContain('1 sem carteira');
  });
});

describe('stress', () => {
  const overview = buildOverview();

  it('o cenário da URL vale; se não existe, vale o primeiro da casa', () => {
    expect(pickScenarioId(overview.casa, 'c2')).toBe('c2');
    expect(pickScenarioId(overview.casa, 'xx')).toBe('c1');
    expect(pickScenarioId(overview.casa, null)).toBe('c1');
    expect(pickScenarioId([], null)).toBeNull();
  });

  it('os fundos do cenário vêm do pior para o melhor', () => {
    expect(fundsInScenario(overview.fundos, 'c1').map((item) => item.fund)).toEqual([
      'Gama',
      'Alfa',
    ]);
    expect(fundsInScenario(overview.fundos, 'c2').map((item) => item.fund)).toEqual([
      'Alfa',
      'Gama',
    ]);
  });
});

describe('liquidez no resumo', () => {
  it('sem avaliação não vira número', () => {
    expect(liquidityChip(null).label).toBe('sem avaliação de liquidez');
  });

  it('pressão tem terracota e cadastro incompleto tem terracota suave', () => {
    expect(liquidityChip({ cobertura: 'avaliada', sob_pressao: true }).tone).toBe('alert');
    expect(liquidityChip({ cobertura: 'nao_avaliada' }).tone).toBe('soft');
    expect(liquidityChip({ cobertura: 'avaliada' }).tone).toBe('neutral');
  });
});

describe('abas', () => {
  it('valor desconhecido cai em fundos', () => {
    expect(parseTab('stress')).toBe('stress');
    expect(parseTab('cenarios')).toBe('cenarios');
    expect(parseTab('x')).toBe('fundos');
    expect(parseTab(null)).toBe('fundos');
  });
});

describe('choque', () => {
  it('vale de −100 a 1000', () => {
    expect(validateShock(-100)).toBeNull();
    expect(validateShock(1000)).toBeNull();
    expect(validateShock(0)).toBeNull();
    expect(validateShock(-100.1)).not.toBeNull();
    expect(validateShock(1000.5)).not.toBeNull();
  });

  it('lê número em pt-BR e recusa texto', () => {
    expect(parseDecimal('-30,5')).toBe(-30.5);
    expect(parseDecimal('−30')).toBe(-30);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
  });

  it('resume a lista curta de choques', () => {
    const shocks = [
      { categoria: 'acao', categoria_nome: 'Ação', choque_pct: -30 },
      { categoria: 'cota_fii', categoria_nome: 'Cota de FII', choque_pct: -20 },
      { categoria: 'x', categoria_nome: null, choque_pct: 5.5 },
    ];
    expect(shocksSummary(shocks)).toBe('Ação −30%, Cota de FII −20%, x +5,5%');
    expect(shocksSummary(shocks, 2)).toBe('Ação −30%, Cota de FII −20%…');
  });
});

describe('corpo do cenário', () => {
  const filled = () => ({
    ...initialScenarioForm('2026-11-13'),
    name: '  Crise  ',
    description: 'Queda forte',
    owner: 'Risco',
  });

  it('manda só as categorias preenchidas', () => {
    const result = buildScenarioBody(
      { ...filled(), shocks: { acao: '-30', cota_fii: '-20,5', cdb: '  ' } },
      categories
    );
    expect(result).toEqual({
      ok: true,
      body: {
        nome: 'Crise',
        descricao: 'Queda forte',
        choques: { acao: -30, cota_fii: -20.5 },
        dono: 'Risco',
        vigencia_desde: '2026-11-13',
      },
    });
  });

  it('exige ao menos um choque', () => {
    const result = buildScenarioBody(filled(), categories);
    expect(result).toEqual({
      ok: false,
      message: 'Informe o choque de ao menos uma categoria.',
    });
  });

  it('recusa choque fora da faixa e texto que não é número', () => {
    const outOfRange = buildScenarioBody({ ...filled(), shocks: { acao: '-101' } }, categories);
    expect(outOfRange.ok).toBe(false);
    const text = buildScenarioBody({ ...filled(), shocks: { acao: 'muito' } }, categories);
    expect(text).toEqual({ ok: false, message: 'O choque de Ação precisa ser um número.' });
  });

  it('exige nome, descrição e dono, como a API', () => {
    const result = buildScenarioBody(
      { ...filled(), name: ' ', shocks: { acao: '-10' } },
      categories
    );
    expect(result).toEqual({
      ok: false,
      message: 'Dê um nome ao cenário (ao menos 3 caracteres).',
    });
    const shortDescription = buildScenarioBody(
      { ...filled(), description: 'Curta', shocks: { acao: '-10' } },
      categories
    );
    expect(shortDescription).toEqual({
      ok: false,
      message: 'Descreva o cenário em pelo menos 10 caracteres.',
    });
    const noOwner = buildScenarioBody(
      { ...filled(), owner: '', shocks: { acao: '-10' } },
      categories
    );
    expect(noOwner).toEqual({
      ok: false,
      message: 'Diga quem responde pelos números (ao menos 3 caracteres).',
    });
  });
});

describe('encerrar cenário', () => {
  it('pede uma data válida', () => {
    expect(buildEndDate('2026-11-13')).toEqual({ ok: true, date: '2026-11-13' });
    expect(buildEndDate('')).toEqual({ ok: false, message: 'Informe uma data válida.' });
  });
});
