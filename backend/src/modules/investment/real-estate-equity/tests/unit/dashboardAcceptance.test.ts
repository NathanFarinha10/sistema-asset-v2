import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { buildEquityDashboard, type EquityProject } from '../../utils/dashboard';
import { parseLegacyExport } from '../../utils/legacyExportReader';
import { planEquityImport } from '../../utils/legacyImport';

/**
 * A aceitação do dashboard sobre os 29 empreendimentos reais (pacote real-estate-equity, casos 1 a
 * 7 e 17 a 19): a exportação inteira do sistema anterior passa pelo planejador da importação e pelo
 * dashboard, e o resultado é conferido com `exportacao/aceitacao.json`. O pacote é a especificação:
 * o teste lê direto de `docs/migracao/pacotes/real-estate-equity/exportacao/`.
 */

// O `npm test` roda de `backend/`; o pacote mora na raiz do repositório, ao lado.
const folder = resolve(process.cwd(), '..', 'docs/migracao/pacotes/real-estate-equity/exportacao');
const read = (name: string) => readFileSync(join(folder, name), 'utf8');

const expectedSchema = z.object({
  data_de_referencia: z.string(),
  dashboard: z.object({
    projetos: z.number(),
    encerrados: z.number(),
    nav_total: z.number(),
    pe: z.object({
      paid_in: z.number(),
      distributions: z.number(),
      nav: z.number(),
      dpi: z.number(),
      rvpi: z.number(),
      tvpi: z.number(),
      pooled_irr: z.number(),
    }),
    consolidado: z.object({
      meses: z.number(),
      inicio: z.string(),
      fim: z.string(),
      total_antes: z.number(),
      total_apos: z.number(),
      custo_financiamento: z.number(),
      exposicao_maxima_antes: z.number(),
      exposicao_maxima_apos: z.number(),
      mes_exposicao_maxima_apos: z.string(),
      mes_virada_apos: z.string(),
      tir_antes: z.number(),
      tir_apos: z.number(),
      alavancagem_poupou: z.number(),
    }),
    safras: z.array(
      z.object({
        safra: z.number(),
        projetos: z.number(),
        capital_chamado: z.number(),
        tvpi: z.number(),
        dpi: z.number(),
        tir: z.number(),
      }),
    ),
  }),
  cadastro: z.object({
    vgv_total: z.number(),
    unidades_total: z.number(),
    projetos_com_unidades: z.number(),
  }),
});

const expected = expectedSchema.parse(JSON.parse(read('aceitacao.json')));
const exported = parseLegacyExport(read);
const plan = planEquityImport(exported);

const projects: EquityProject[] = plan.projects.map((dataset) => ({
  id: dataset.code,
  name: dataset.name,
  facts: dataset.facts,
  flowRows: dataset.flowRows,
  movements: dataset.movements,
  valuations: dataset.valuations,
}));
const dashboard = buildEquityDashboard(projects, expected.data_de_referencia);

const cents = (value: number, target: number) =>
  expect(Math.abs(value - target)).toBeLessThan(0.06);
/**
 * O que deriva das rubricas difere da coluna da planilha em até R$ 0,03 por mês (a planilha arredonda
 * cada coluna ao centavo), e a diferença se acumula: nos totais da carteira, alguns reais em bilhões.
 */
const reais = (value: number, target: number) => expect(Math.abs(value - target)).toBeLessThan(10);
const near = (value: number | null, target: number, tolerance: number) => {
  expect(value).not.toBeNull();
  expect(Math.abs((value as number) - target)).toBeLessThanOrEqual(tolerance);
};

describe('a importação da exportação inteira', () => {
  it('traz os 29 projetos, os 1.008 movimentos modelados, as 26 marcações e as 29 medições', () => {
    expect(plan.counts).toMatchObject({
      projects: 29,
      movements: 1008,
      valuations: 26,
      measurements: 29,
    });
  });

  it('descarta só a linha-modelo de ruído de cada projeto (16) e mantém os demais meses', () => {
    expect(plan.findings.filter((f) => f.code === 'linha_de_ruido')).toHaveLength(16);
    expect(plan.counts.flowRows).toBe(4667 - 16);
  });

  it('as rubricas reproduzem a projeção da planilha nos 29 projetos (diferença máxima de R$ 0,03)', () => {
    expect(plan.conference).toHaveLength(29);
    expect(Math.max(...plan.conference.map((c) => c.maxDifference))).toBeLessThanOrEqual(0.0301);
    expect(plan.findings.map((f) => f.code)).not.toContain('rubrica_nao_reproduz_a_projecao');
  });

  it('nenhum projeto fica sem código nem sem fluxo', () => {
    expect(plan.findings.map((f) => f.code)).not.toContain('projeto_sem_codigo');
    expect(dashboard.projectsWithoutFlow).toEqual([]);
  });
});

describe('casos 1 e 2 · contagem e carteira', () => {
  it('29 projetos, 11 entregues, VGV, unidades e projetos com unidades', () => {
    expect(dashboard.count).toBe(expected.dashboard.projetos);
    expect(dashboard.delivered).toBe(expected.dashboard.encerrados);
    cents(dashboard.totalVgv, expected.cadastro.vgv_total);
    expect(dashboard.totalUnits).toBe(expected.cadastro.unidades_total);
    expect(dashboard.projectsWithUnits).toBe(expected.cadastro.projetos_com_unidades);
  });
});

describe('casos 3 e 4 · TIR agregada e MOIC', () => {
  const { portfolio } = dashboard;

  it('aportado, distribuído e NAV', () => {
    cents(portfolio.paidIn, expected.dashboard.pe.paid_in);
    cents(portfolio.distributions, expected.dashboard.pe.distributions);
    reais(portfolio.nav, expected.dashboard.pe.nav);
    reais(portfolio.nav, expected.dashboard.nav_total);
  });

  it('DPI 0,49x, RVPI 0,85x e TVPI (MOIC) 1,33x', () => {
    near(portfolio.dpi, expected.dashboard.pe.dpi, 0.005);
    near(portfolio.rvpi, expected.dashboard.pe.rvpi, 0.005);
    near(portfolio.tvpi, expected.dashboard.pe.tvpi, 0.005);
    expect(portfolio.moic).toBe(portfolio.tvpi);
  });

  it('TIR agregada de 13,5%', () => {
    near(portfolio.pooledIrr, expected.dashboard.pe.pooled_irr, 0.0006);
  });
});

describe('casos 5 e 6 · caixa consolidado projetado', () => {
  const { consolidated } = dashboard;
  const expectedSummary = expected.dashboard.consolidado;

  it('com financiamento: resultado, capital exigido, mês do pico, payback e TIR', () => {
    reais(consolidated.totalAfter, expectedSummary.total_apos);
    reais(consolidated.peakExposureAfter, expectedSummary.exposicao_maxima_apos);
    expect(consolidated.peakExposureMonthAfter).toBe(expectedSummary.mes_exposicao_maxima_apos);
    expect(consolidated.breakevenMonthAfter).toBe(expectedSummary.mes_virada_apos);
    near(consolidated.irrAfter, expectedSummary.tir_apos, 0.00006);
  });

  it('sem financiamento, o custo do financiamento e o capital poupado', () => {
    reais(consolidated.totalBefore, expectedSummary.total_antes);
    reais(consolidated.peakExposureBefore, expectedSummary.exposicao_maxima_antes);
    near(consolidated.irrBefore, expectedSummary.tir_antes, 0.00006);
    reais(consolidated.financingCost, expectedSummary.custo_financiamento);
    reais(consolidated.capitalSavedByFinancing, expectedSummary.alavancagem_poupou);
  });

  it('o horizonte vai de 01/2016 a 12/2045', () => {
    expect(consolidated.start).toBe(expectedSummary.inicio);
    expect(consolidated.end).toBe(expectedSummary.fim);
    expect(consolidated.months).toBe(expectedSummary.meses);
  });
});

describe('caso 19 · safras', () => {
  it('capital chamado, TVPI e DPI de cada safra batem com o pacote', () => {
    expect(dashboard.byVintage.map((v) => v.vintage)).toEqual(
      expected.dashboard.safras.map((s) => s.safra),
    );
    for (const safra of expected.dashboard.safras) {
      const cohort = dashboard.byVintage.find((v) => v.vintage === safra.safra);
      expect(cohort?.count).toBe(safra.projetos);
      cents(cohort?.paidIn as number, safra.capital_chamado);
      near(cohort?.tvpi ?? null, safra.tvpi, 0.0001);
      near(cohort?.dpi ?? null, safra.dpi, 0.0001);
    }
  });

  it('a TIR de cada safra bate com o pacote, exceto a de 2026, que não se reporta', () => {
    for (const safra of expected.dashboard.safras) {
      const cohort = dashboard.byVintage.find((v) => v.vintage === safra.safra);
      if (safra.safra === 2026) {
        // R$ 144.872,50 de capital chamado e NAV cheio: o sistema anterior mostrava 16.781,8%.
        expect(safra.tir).toBeGreaterThan(100);
        expect(cohort?.irr).toBeNull();
        continue;
      }
      near(cohort?.irr ?? null, safra.tir, 0.00006);
    }
  });
});

describe('track record', () => {
  it('põe os entregues primeiro e cada projeto traz a fonte dos números', () => {
    const delivered = dashboard.trackRecord.filter((t) => t.delivered).length;
    expect(dashboard.trackRecord.slice(0, delivered).every((t) => t.delivered)).toBe(true);
    expect(dashboard.trackRecord.every((t) => t.source === 'spreadsheet')).toBe(true);
  });

  it('Acacias: resultado, TIR e capital exigido do pacote', () => {
    const acacias = dashboard.trackRecord.find((t) => t.name === 'Acacias');
    reais(acacias?.projectedProfit as number, 188_074_166.22);
    near(acacias?.irr ?? null, 0.2203, 0.00006);
    reais(acacias?.peakExposure as number, 44_523_807.48);
    expect(acacias?.breakevenMonth).toBe('2035-01');
  });
});
