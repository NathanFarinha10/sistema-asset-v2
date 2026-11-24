import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { applyCorrections } from '../../utils/effectiveFact';
import { concentration, creditKpis, debtorGroups } from '../../utils/creditIndicators';
import {
  DEFAULT_CONFIGURATION,
  DEFAULT_PDD_SCALE,
  type CreditConfiguration,
} from '../../utils/creditMethodology';
import { isEligible, portfolioProvision, provisionOf } from '../../utils/creditProvision';
import { CREDIT_ENGINE_VERSIONS, runCreditAssessment } from '../../utils/creditAssessment';
import { assessCredit } from '../../utils/creditRating';
import type { CreditExposure } from '../../utils/creditTypes';
import { planCreditLoad } from '../../utils/legacyCreditLoad';
import { parseLegacyCreditExport } from '../../utils/legacyCreditReader';

/**
 * A carteira REAL de 28 CCIs, ponta a ponta: os fatos da carga (fixture anonimizada) passam pelos
 * motores e reproduzem os números de aceitação do pacote gestao-de-ccis (seção 5), que o sistema
 * anterior gravou em `expected-28-ccis.json` (rating, nota, faixa, provisão, arrasto, elegibilidade).
 */
const FIXTURES = join(__dirname, '..', 'fixtures');

interface Expected {
  codigo: string;
  veiculo: string;
  devedor: string;
  saldo: number;
  garantia: number | null;
  dias: number;
  inad: number;
  rating: string;
  score: number;
  pdd_pct: number;
  pdd: number;
  arrastado: boolean;
  ltv: number | null;
  elegivel: boolean;
}
const EXPECTED: Expected[] = JSON.parse(
  readFileSync(join(FIXTURES, 'expected-28-ccis.json'), 'utf8'),
);

const plan = planCreditLoad(
  parseLegacyCreditExport(
    (name) => (name === 'execucao.json' ? '[]' : readFileSync(join(FIXTURES, name), 'utf8')),
    '2026-11-24',
  ),
  [],
);

/** A configuração em uso em produção: o padrão de fábrica e a régua de HIGH REALTY sem PDD. */
const CONFIG: CreditConfiguration = {
  ...DEFAULT_CONFIGURATION,
  vehicleScales: { 'HIGH REALTY LTDA': { noProvision: true } },
};

const PORTFOLIO: CreditExposure[] = plan.contracts.map((contract) => {
  const { values } = applyCorrections(contract.fact, contract.corrections);
  return {
    id: contract.code,
    code: contract.code,
    debtor: values.debtorName,
    vehicle: values.vehicle,
    balance: values.balance,
    collateralValue: values.collateralValue,
    retainedCollateral: null,
    overdueAmount: values.overdueAmount,
    daysPastDue: values.daysPastDue,
    rate: values.rate,
    duration: values.duration,
    indexer: values.indexer,
    dataBase: contract.fact.dataBase,
    dscr: null,
    qualitative: {},
    declaredDefault: false,
    inRecovery: false,
    manualRating: null,
    manualEligible: null,
  };
});
const byCode = (code: string) => PORTFOLIO.find((e) => e.code === code) as CreditExposure;

const close = (value: number | null, expected: number, tolerance = 0.01) =>
  expect(Math.abs((value as number) - expected)).toBeLessThanOrEqual(tolerance);

describe('a carteira real de 28 CCIs (números de aceitação)', () => {
  it('cada CCI reproduz o rating, a nota, a faixa, a provisão, o arrasto e a elegibilidade', () => {
    expect(PORTFOLIO).toHaveLength(EXPECTED.length);
    for (const expected of EXPECTED) {
      const e = byCode(expected.codigo);
      const rating = assessCredit(e, CONFIG.methodology);
      const provision = provisionOf(e, PORTFOLIO, CONFIG);
      expect(rating.rating, `${expected.codigo} rating`).toBe(expected.rating);
      close(rating.score, expected.score);
      expect(provision.pct, `${expected.codigo} % da régua`).toBe(expected.pdd_pct);
      close(provision.amount, expected.pdd);
      expect(provision.dragged, `${expected.codigo} arrasto`).toBe(expected.arrastado);
      expect(isEligible(e, CONFIG), `${expected.codigo} elegível`).toBe(expected.elegivel);
    }
  });

  it('totais: saldo R$ 22.174.152,73; garantia R$ 40.132.462,82; LTV 55,25%', () => {
    const kpis = creditKpis(PORTFOLIO, PORTFOLIO, CONFIG);
    close(kpis.balance, 22_174_152.73);
    close(kpis.collateral, 40_132_462.82);
    close(kpis.ltv, 55.25);
  });

  it('o LTV só das CCIs com garantia é 54,74% (as duas sem garantia inflam o da carteira)', () => {
    close(creditKpis(PORTFOLIO, PORTFOLIO, CONFIG).ltvCovered, 54.74);
  });

  it('provisão R$ 10.701.743,05 (48,26%); sem o arrasto, R$ 10.636.654,90; o arrasto custa R$ 65.088,14 e alcança 7 CCIs', () => {
    const result = portfolioProvision(PORTFOLIO, PORTFOLIO, CONFIG);
    close(result.provision, 10_701_743.05);
    close(result.pct, 48.2622, 0.001);
    close(result.provisionWithoutDrag, 10_636_654.9);
    close(result.dragEffect, 65_088.14);
    expect(result.dragged).toBe(7);
    close(result.net, 11_472_409.68);
  });

  it('atraso e inadimplência: 88,02% do saldo com atraso; 53,61% com mais de 90 dias; 18 CCIs e R$ 4.630.498,52 vencidos', () => {
    const kpis = creditKpis(PORTFOLIO, PORTFOLIO, CONFIG);
    close(kpis.pctPastDue, 88.02);
    close(kpis.pctOver90, 53.61);
    expect(kpis.overdueCount).toBe(18);
    close(kpis.overdueAmount, 4_630_498.52);
    close(kpis.pctOverdue, 20.8824, 0.001);
  });

  it('elegibilidade: 16 CCIs e R$ 10.287.581,96', () => {
    const kpis = creditKpis(PORTFOLIO, PORTFOLIO, CONFIG);
    expect(kpis.eligibleCount).toBe(16);
    close(kpis.eligibleAmount, 10_287_581.96);
    close(kpis.ineligibleAmount, 11_886_570.77);
  });

  it('duration e taxa médias ponderadas: 3,365 anos e 13,857% a.a.', () => {
    const kpis = creditKpis(PORTFOLIO, PORTFOLIO, CONFIG);
    close(kpis.durationAvg, 3.365, 0.001);
    close(kpis.rateAvg, 13.857, 0.001);
  });

  it('19 devedores; os cinco maiores concentram 56,98% do saldo', () => {
    expect(debtorGroups(PORTFOLIO, CONFIG)).toHaveLength(19);
    close(concentration(PORTFOLIO, CONFIG, 5), 56.98);
  });

  it('o devedor de 10 CCIs em dia ou com 21 dias provisiona todas pela faixa de 16 a 30 dias (4,71%)', () => {
    const debtor = byCode('CCI-HB-503181').debtor;
    const group = PORTFOLIO.filter((e) => e.debtor === debtor);
    expect(group).toHaveLength(10);
    for (const e of group) expect(provisionOf(e, PORTFOLIO, CONFIG).pct).toBe(4.71);
    expect(group.filter((e) => (e.daysPastDue ?? 0) === 0)).toHaveLength(7);
  });

  it('HIGH REALTY é sem PDD: as duas CCIs (1.495 e 1.439 dias) têm provisão zero e rating D', () => {
    for (const code of ['22C00048306', '22E01056901']) {
      const e = byCode(code);
      expect(provisionOf(e, PORTFOLIO, CONFIG).amount).toBe(0);
      expect(assessCredit(e, CONFIG.methodology).rating).toBe('D');
    }
  });

  it('a faixa de mais de 360 dias mostra o percentual efetivo (97,4%), não o 0% da primeira CCI', () => {
    const band = portfolioProvision(PORTFOLIO, PORTFOLIO, CONFIG).byBand.find(
      (b) => b.band.id === 'f360p',
    );
    expect(band?.count).toBe(9);
    close(band?.effectivePct ?? null, 97.43, 0.01);
  });

  it('a nota usa só LTV e atraso (nenhuma CCI tem DSCR ou critério qualitativo): todas saem preliminares', () => {
    // Antes, AAA e AA+ saíam publicados com cobertura de 60%. Agora o rating aparece e vem marcado.
    const aaa = assessCredit(byCode('CCI-HB-503193'), CONFIG.methodology);
    expect(aaa.rating).toBe('AAA');
    close(aaa.coverage, 0.6, 1e-9);
    expect(aaa.preliminary).toBe(true);
    close(assessCredit(byCode('22C00048306'), CONFIG.methodology).coverage, 0.3, 1e-9);

    const all = PORTFOLIO.map((e) => assessCredit(e, CONFIG.methodology));
    expect(all.every((r) => r.preliminary)).toBe(true);
    const meanCoverage = all.reduce((sum, r) => sum + r.coverage, 0) / all.length;
    close(meanCoverage, 0.5786, 0.0001);
  });

  it('rating D por nota baixa não é default declarado (LTV 138,8% e 2.232 dias dão nota 0)', () => {
    const result = assessCredit(byCode('CCI-WH-335002'), CONFIG.methodology);
    expect(result.rating).toBe('D');
    expect(result.score).toBe(0);
    expect(result.declaredDefault).toBe(false);
  });

  it('casos nominais: AAA (LTV 23%), CC por teto de atraso (598 dias), CCC por 97 dias, BBB- no piso', () => {
    expect(assessCredit(byCode('CCI-HB-503193'), CONFIG.methodology).rating).toBe('AAA');
    const cc = assessCredit(byCode('CCI-HB-503176'), CONFIG.methodology);
    expect(cc.rating).toBe('CC');
    expect(cc.ceilings.some((c) => c.reason.includes('180'))).toBe(true);
    expect(assessCredit(byCode('CCI-WH-546863'), CONFIG.methodology).rating).toBe('CCC');
    expect(provisionOf(byCode('CCI-WH-546863'), PORTFOLIO, CONFIG).pct).toBe(28.56);
    expect(assessCredit(byCode('CCI-HB-547942'), CONFIG.methodology).rating).toBe('BBB-');
  });

  it('a distribuição de rating da carteira bate com o pacote', () => {
    const counts: Record<string, number> = {};
    for (const e of PORTFOLIO) {
      const rating = assessCredit(e, CONFIG.methodology).rating as string;
      counts[rating] = (counts[rating] ?? 0) + 1;
    }
    expect(counts).toEqual({
      AAA: 2,
      'AA+': 3,
      AA: 4,
      A: 2,
      'BBB+': 3,
      BBB: 1,
      'BBB-': 1,
      CCC: 1,
      CC: 3,
      C: 1,
      D: 7,
    });
  });

  it('a execução do motor resume a carteira: 28 CCIs, todas preliminares, e o mesmo resultado a cada vez', () => {
    const run = runCreditAssessment(PORTFOLIO, CONFIG);
    expect(run.items).toHaveLength(28);
    expect(run.summary.preliminaryCount).toBe(28);
    // 31/07 e 28/07 são o mesmo mês: a data-base da carteira é a mais recente, sem divergência.
    expect(run.summary.dataBase).toBe('2026-07-31');
    expect(run.summary.divergentDataBase).toBe(false);
    close(run.summary.provision.provision, 10_701_743.05);
    close(run.summary.kpis.balance, 22_174_152.73);
    close(run.summary.concentrationTop5, 56.98);
    expect(run.summary.ratingDistribution['D']).toBe(7);
    expect(runCreditAssessment(PORTFOLIO, CONFIG)).toEqual(run);
  });

  it('cada item guarda o LTV e a nota de cada pilar e critério, para a tela ler sem refazer a conta', () => {
    const run = runCreditAssessment(PORTFOLIO, CONFIG);
    const item = run.items.find((i) => i.code === 'CCI-HB-503193');
    close(item?.ltv ?? null, 23.05, 0.01);
    expect(item?.rating.pillars.map((p) => p.id)).toEqual([
      'colateral',
      'fluxo',
      'credito',
      'estrutura',
    ]);
    // Só LTV e atraso têm nota: o pilar de fluxo e o de estrutura ficam sem nota, nunca zero.
    expect(item?.rating.pillars.find((p) => p.id === 'fluxo')?.score).toBeNull();
    expect(item?.rating.pillars.find((p) => p.id === 'colateral')?.score).not.toBeNull();
    // Sem garantia, o LTV é nulo e o pilar de colateral também.
    const noCollateral = run.items.find((i) => i.code === '22C00048306');
    expect(noCollateral?.ltv).toBeNull();
    expect(noCollateral?.rating.pillars.find((p) => p.id === 'colateral')?.score).toBeNull();
    expect(CREDIT_ENGINE_VERSIONS.assessment).toBe('1.1.0');
  });

  it('a régua padrão é a de 15 faixas (a de HIGH REALTY é só do veículo)', () => {
    expect(DEFAULT_PDD_SCALE).toHaveLength(15);
    expect(CONFIG.pddScale).toBe(DEFAULT_PDD_SCALE);
  });
});
