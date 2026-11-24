import { describe, expect, it } from 'vitest';

import {
  detailOfCredit,
  exposureOf,
  summarizeCredit,
  totalsOf,
  type CreditSource,
  type VehicleSource,
} from '../../utils/creditView';

const TODAY = '2026-11-24';

const vehicles = new Map<string, VehicleSource>([
  ['v1', { id: 'v1', name: 'FIDC A', fundId: 'f1', fundName: 'FIDC A (plataforma)' }],
  ['v2', { id: 'v2', name: 'FIDC B', fundId: null, fundName: null }],
]);

const source = (patch: Partial<CreditSource> = {}): CreditSource => ({
  instrumentId: 'i1',
  name: 'CCI-HB-1',
  identifiers: [
    { kind: 'rotulo_fonte', value: 'CCI-HB-1', source: 'sistema_anterior' },
    { kind: 'cetip', value: '22C00048306', source: 'sistema_anterior' },
  ],
  fact: {
    id: 'f',
    dataBase: '2026-07-31',
    source: 'sistema_anterior',
    vehicleId: 'v1',
    debtorName: 'DEVEDOR 01',
    balance: 1000,
    collateralValue: 2000,
    overdueAmount: 100,
    daysPastDue: 10,
    paidInstallments: 3,
    totalInstallments: 12,
    rate: 14.5,
    indexer: 'IPCA',
    duration: 3,
    maturity: '2030-01-01',
    issuedMonth: '2022-05',
    issuedAmount: null,
    purpose: null,
    behavior: [0, 0, 1],
    amortization: 'PRICE',
    details: { assignor: 'FIDC X' },
  },
  corrections: [],
  executions: [],
  analysis: [],
  collateral: null,
  transfers: [],
  ...patch,
});

describe('a CCI como a tela lê', () => {
  it('traz os códigos, o veículo e o fato, com a fonte e a data-base', () => {
    const summary = summarizeCredit(source(), vehicles, TODAY);
    expect(summary.codes).toEqual({ cetip: '22C00048306', servicer: 'CCI-HB-1' });
    expect(summary.vehicle?.fundName).toBe('FIDC A (plataforma)');
    expect(summary.dataBase).toBe('2026-07-31');
    expect(summary.source).toBe('sistema_anterior');
    expect(summary.correctedFields).toEqual([]);
  });

  it('a correção do analista vale sobre a servicer e aparece como corrigida', () => {
    const summary = summarizeCredit(
      source({ corrections: [{ field: 'daysPastDue', value: 1495 }] }),
      vehicles,
      TODAY,
    );
    expect(summary.daysPastDue).toBe(1495);
    expect(summary.balance).toBe(1000);
    expect(summary.correctedFields).toEqual(['daysPastDue']);
  });

  it('o veículo corrigido é achado pelo nome no cadastro de veículos', () => {
    const summary = summarizeCredit(
      source({ corrections: [{ field: 'vehicle', value: 'fidc b' }] }),
      vehicles,
      TODAY,
    );
    expect(summary.vehicle?.id).toBe('v2');
  });

  it('correção de campo que não existe é ignorada, não inventa coluna', () => {
    const summary = summarizeCredit(
      source({ corrections: [{ field: 'rating', value: 'AAA' }] }),
      vehicles,
      TODAY,
    );
    expect(summary.correctedFields).toEqual([]);
  });

  it('a execução sem marco datado não inventa dias', () => {
    const summary = summarizeCredit(
      source({
        executions: [{ id: 'e1', stage: 'notificacao', date: null, note: null, reversesId: null }],
      }),
      vehicles,
      TODAY,
    );
    expect(summary.execution.stage).toBe('notificacao');
    expect(summary.execution.days).toBeNull();
  });

  it('o detalhe traz o fluxo e os marcos, sem os estornos', () => {
    const detail = detailOfCredit(
      source({
        executions: [
          { id: 'a', stage: 'docs', date: '2026-10-01', note: null, reversesId: null },
          { id: 'b', stage: 'notificacao', date: '2026-11-01', note: 'x', reversesId: null },
        ],
      }),
      vehicles,
      TODAY,
    );
    expect(detail.markers.map((m) => m.stage)).toEqual(['docs', 'notificacao']);
    expect(detail.flow.find((step) => step.state === 'current')?.key).toBe('notificacao');
    expect(detail.execution.days).toBe(23);
    expect(detail.behavior).toEqual([0, 0, 1]);
  });
});

describe('a exposição que o motor lê', () => {
  it('sem decisão e sem colateral é a mesma de antes: nada de análise, colateral nulo', () => {
    const exposure = exposureOf(source(), vehicles);
    expect(exposure).toMatchObject({
      retainedCollateral: null,
      dscr: null,
      qualitative: {},
      declaredDefault: false,
      inRecovery: false,
      manualRating: null,
      manualEligible: null,
    });
  });

  it('as decisões vigentes e o colateral retido (inicial menos repasses) entram na exposição', () => {
    const exposure = exposureOf(
      source({
        analysis: [
          { kind: 'dscr', key: '', value: 1.4, cleared: false },
          { kind: 'committee_rating', key: '', value: 'BB', cleared: false },
          { kind: 'declared_default', key: '', value: true, cleared: false },
        ],
        collateral: {
          hasRetention: true,
          initialRetained: 300,
          targetLtv: 70,
          reviewMonths: 3,
          nextReview: null,
          forcedSaleValue: null,
          appraisalDate: null,
          state: null,
          location: null,
          typology: null,
          areaM2: null,
          folderUrl: null,
        },
        transfers: [{ id: 't', date: '2026-10-01', amount: 100, note: null, reversesId: null }],
      }),
      vehicles,
    );
    expect(exposure.dscr).toBe(1.4);
    expect(exposure.manualRating).toBe('BB');
    expect(exposure.declaredDefault).toBe(true);
    expect(exposure.retainedCollateral).toBe(200);
  });

  it('o detalhe traz o colateral e o LTV do laudo como controle do analista', () => {
    const detail = detailOfCredit(
      source({
        collateral: {
          hasRetention: true,
          initialRetained: 500,
          targetLtv: 50,
          reviewMonths: 6,
          nextReview: '2027-01-15',
          forcedSaleValue: 1600,
          appraisalDate: '2026-06-01',
          state: 'SP',
          location: 'Campinas',
          typology: 'Home Equity',
          areaM2: 120,
          folderUrl: 'https://drive.example.com/x',
        },
      }),
      vehicles,
      TODAY,
    );
    expect(detail.collateral.retained).toBe(500);
    expect(detail.collateral.targetLtv).toBe(50);
    expect(detail.collateral.property.state).toBe('SP');
    expect(detail.collateral.forcedSaleLtv).toBe(62.5);
    expect(detail.collateral.forcedSaleDiscount).toBeCloseTo(20, 10);
  });
});

describe('totais da lista', () => {
  it('soma saldo, garantia (só de quem tem) e vencido, sem derivar métrica', () => {
    const items = [
      summarizeCredit(source(), vehicles, TODAY),
      summarizeCredit(
        source({
          instrumentId: 'i2',
          fact: { ...source().fact, balance: 500, collateralValue: null, overdueAmount: null },
          executions: [{ id: 'e', stage: 'judicial', date: null, note: null, reversesId: null }],
        }),
        vehicles,
        TODAY,
      ),
    ];
    expect(totalsOf(items)).toEqual({
      count: 2,
      balance: 1500,
      withCollateral: 1,
      collateralValue: 2000,
      withOverdue: 1,
      overdueAmount: 100,
      inExecution: 1,
    });
  });
});
