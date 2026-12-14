import { describe, expect, it } from 'vitest';

import {
  largestHolder,
  liquidationCurve,
  liquidityKind,
  liquidWithin,
  pressureReasons,
  redemptionCoverage,
  toPositions,
  type LiquidityLine,
  type LiquidityPosition,
} from '../../utils/liquidity';
import { redemptionHorizon, suggestDates } from '../../utils/terms';

const AS_OF = '2026-09-24';

const pos = (over: Partial<LiquidityPosition>): LiquidityPosition => ({
  key: 'k',
  label: 'Ativo',
  kind: 'caixa',
  marketValue: 0,
  maturity: null,
  dailyVolume: null,
  redemptionDays: null,
  ...over,
});

const line = (over: Partial<LiquidityLine>): LiquidityLine => ({
  block: 'titprivado',
  description: 'Linha',
  marketValue: 0,
  maturity: null,
  hasRepo: false,
  instrumentId: null,
  ...over,
});

const curve = (positions: LiquidityPosition[], netAssets = 100) =>
  liquidationCurve({ positions, netAssets, asOf: AS_OF });

describe('a natureza de cada linha', () => {
  it('o cadastro vence o bloco do arquivo: a participação vinda como ação é ilíquida (armadilha 11)', () => {
    const info = { name: 'HIGH DES IMO', category: 'participacao' };
    expect(liquidityKind(line({ block: 'acoes', instrumentId: 'x' }), info)).toBe('participacao');
    expect(liquidityKind(line({ block: 'acoes' }), null)).toBe('acao');
  });

  it('compromissada pelo `<compromisso>` ou pela descrição', () => {
    expect(liquidityKind(line({ block: 'titpublico', hasRepo: true }), null)).toBe('compromissada');
    expect(liquidityKind(line({ description: 'OPERAÇÃO COMPROMISSADA' }), null)).toBe(
      'compromissada',
    );
  });

  it('bloco desconhecido não cai num prazo qualquer', () => {
    expect(liquidityKind(line({ block: 'swap' }), null)).toBe('desconhecido');
  });

  it('o perfil de liquidez do cadastro chega à posição', () => {
    const [p] = toPositions(
      [line({ block: 'cotas', instrumentId: 'fyto', marketValue: 10 })],
      new Map([['fyto', { name: 'FYTO11', category: 'cota_fii' }]]),
      new Map([['fyto', { dailyVolume: 111_000, redemptionDays: null }]]),
    );
    expect(p).toMatchObject({ kind: 'cota', label: 'FYTO11', dailyVolume: 111_000 });
  });
});

describe('a curva de desmonte', () => {
  it('caixa e compromissada são o caixa de hoje; título público em D+1; ação em D+2', () => {
    const c = curve([
      pos({ kind: 'caixa', marketValue: 10 }),
      pos({ kind: 'compromissada', marketValue: 20 }),
      pos({ kind: 'titulo_publico', marketValue: 30 }),
      pos({ kind: 'acao', marketValue: 40 }),
    ]);
    expect(c.cashToday).toBe(30);
    expect(c.steps.map((s) => s.value)).toEqual([30, 60, 100, 100, 100, 100]);
    expect(c.fullLiquidityDay).toBe(2);
  });

  it('renda fixa vira caixa no vencimento; vencida ou sem vencimento é ilíquida', () => {
    const c = curve([
      pos({ kind: 'renda_fixa', marketValue: 10, maturity: '2026-10-24' }),
      pos({ kind: 'renda_fixa', marketValue: 20, maturity: '2026-01-01' }),
      pos({ kind: 'renda_fixa', marketValue: 30 }),
    ]);
    expect(liquidWithin(c, 29)).toBe(0);
    expect(liquidWithin(c, 30)).toBe(10);
    expect(c.illiquid.value).toBe(50);
    expect(c.fullLiquidityDay).toBeNull();
  });

  it('o que vence depois do horizonte é ilíquido, não empurrado para o último dia (regra 14)', () => {
    const c = curve([pos({ kind: 'renda_fixa', marketValue: 10, maturity: '2028-01-01' })]);
    expect(c.illiquid.value).toBe(10);
    expect(c.steps[c.steps.length - 1].value).toBe(0);
  });

  it('cota com giro desmonta aos poucos, no máximo o giro por dia', () => {
    const c = curve([pos({ kind: 'cota', marketValue: 300_000, dailyVolume: 111_000 })]);
    expect(liquidWithin(c, 1)).toBe(111_000);
    expect(liquidWithin(c, 2)).toBe(222_000);
    expect(liquidWithin(c, 3)).toBe(300_000);
    expect(c.conversions[0]).toMatchObject({ rule: 'giro', day: 3 });
  });

  it('só uma parte do giro conta: com 20% do giro, a posição leva cinco vezes mais dias', () => {
    const c = liquidationCurve({
      positions: [pos({ kind: 'cota', marketValue: 300_000, dailyVolume: 300_000 })],
      netAssets: 100,
      asOf: AS_OF,
      participationPct: 20,
    });
    expect(liquidWithin(c, 1)).toBe(60_000);
    expect(liquidWithin(c, 4)).toBe(240_000);
    expect(c.conversions[0]).toMatchObject({ rule: 'giro', day: 5 });
  });

  it('ação com giro conhecido é vendida aos poucos, a partir da liquidação em D+2', () => {
    const c = curve([pos({ kind: 'acao', marketValue: 300_000, dailyVolume: 100_000 })]);
    expect(liquidWithin(c, 1)).toBe(0);
    expect(liquidWithin(c, 2)).toBe(100_000);
    expect(liquidWithin(c, 4)).toBe(300_000);
    expect(c.conversions[0]).toMatchObject({ rule: 'giro', day: 4 });
  });

  it('ação com giro que não cobre a posição no horizonte deixa o resto ilíquido', () => {
    const c = liquidationCurve({
      positions: [pos({ kind: 'acao', marketValue: 1_000_000, dailyVolume: 1_000 })],
      netAssets: 100,
      asOf: AS_OF,
      horizonDays: 10,
    });
    // dias 2 a 10: nove dias de R$ 1.000 vendidos
    expect(liquidWithin(c, 10)).toBe(9_000);
    expect(c.illiquid.value).toBe(991_000);
  });

  it('ação sem giro continua inteira em D+2', () => {
    const c = curve([pos({ kind: 'acao', marketValue: 40 })]);
    expect(liquidWithin(c, 1)).toBe(0);
    expect(liquidWithin(c, 2)).toBe(40);
    expect(c.conversions[0].rule).toBe('d2');
  });

  it('cota sem giro usa o prazo de resgate; resgate em D0 é caixa de hoje (zeragem)', () => {
    const c = curve([
      pos({ key: 'a', kind: 'cota', marketValue: 10, redemptionDays: 0 }),
      pos({ key: 'b', kind: 'cota', marketValue: 20, redemptionDays: 4 }),
    ]);
    expect(c.cashToday).toBe(10);
    expect(liquidWithin(c, 4)).toBe(30);
    expect(c.assumedCount).toBe(0);
  });

  it('cota sem giro nem prazo entra em 30 dias e é contada (regra 15)', () => {
    const c = curve([pos({ kind: 'cota', marketValue: 10 })]);
    expect(liquidWithin(c, 29)).toBe(0);
    expect(liquidWithin(c, 30)).toBe(10);
    expect(c.assumedCount).toBe(1);
    expect(c.conversions[0].rule).toBe('prazo_padrao');
  });

  it('participação, imóvel e o que não tem classificação são ilíquidos', () => {
    const c = curve([
      pos({ kind: 'participacao', marketValue: 10 }),
      pos({ kind: 'imovel', marketValue: 20 }),
      pos({ kind: 'desconhecido', marketValue: 30 }),
    ]);
    expect(c.illiquid.value).toBe(60);
  });

  it('% da curva é sobre os ativos; % do degrau também sobre o PL (regra 13)', () => {
    const c = curve([pos({ kind: 'caixa', marketValue: 155 })], 36.9);
    expect(c.steps[0].pctAssets).toBe(100);
    expect(c.steps[0].pctNetAssets).toBeCloseTo(420.05, 1);
  });

  it('valor negativo ou zero não vira caixa', () => {
    const c = curve([
      pos({ kind: 'caixa', marketValue: -5 }),
      pos({ kind: 'acao', marketValue: 0 }),
    ]);
    expect(c.totalAssets).toBe(0);
    expect(c.cashToday).toBe(0);
    expect(c.fullLiquidityDay).toBeNull();
  });
});

describe('cobertura de resgate', () => {
  const liquid = curve([
    pos({ kind: 'caixa', marketValue: 10 }),
    pos({ kind: 'titulo_publico', marketValue: 15 }),
    pos({ kind: 'renda_fixa', marketValue: 75, maturity: '2027-06-30' }),
  ]);

  it('sem condomínio no cadastro, não é avaliada (não vira fechado em silêncio)', () => {
    const c = redemptionCoverage({
      condominium: null,
      horizonDays: 31,
      stressPct: 20,
      queuedAmount: 0,
      curve: liquid,
    });
    expect(c).toMatchObject({ status: 'nao_avaliada', ok: null });
  });

  it('aberto sem prazos também não é avaliada', () => {
    const c = redemptionCoverage({
      condominium: 'aberto',
      horizonDays: null,
      stressPct: 20,
      queuedAmount: 0,
      curve: liquid,
    });
    expect(c.status).toBe('nao_avaliada');
  });

  it('fechado não tem resgate', () => {
    const c = redemptionCoverage({
      condominium: 'fechado',
      horizonDays: null,
      stressPct: 20,
      queuedAmount: 0,
      curve: liquid,
    });
    expect(c.status).toBe('nao_se_aplica');
  });

  it('aberto: o liquidável no prazo contra o stress de 20% do PL', () => {
    const c = redemptionCoverage({
      condominium: 'aberto',
      horizonDays: 1,
      stressPct: 20,
      queuedAmount: 0,
      curve: liquid,
    });
    expect(c).toMatchObject({ status: 'avaliada', required: 20, available: 25, ok: true });
    expect(c.ratio).toBeCloseTo(1.25, 6);
  });

  it('o exigido é o maior entre a fila e o stress (regra 4)', () => {
    const c = redemptionCoverage({
      condominium: 'aberto',
      horizonDays: 1,
      stressPct: 20,
      queuedAmount: 30,
      curve: liquid,
    });
    expect(c).toMatchObject({ required: 30, ok: false, driver: 'fila' });
  });

  it('o resgate total do maior cotista conhecido também entra no exigido (Passivo)', () => {
    const base = { condominium: 'aberto', horizonDays: 1, stressPct: 20, curve: liquid };
    const c = redemptionCoverage({
      ...base,
      queuedAmount: 10,
      largestHolder: { amount: 40, complete: false },
    });
    expect(c).toMatchObject({ required: 40, driver: 'maior_cotista', ok: false });
    expect(c.note).toContain('maior cotista conhecido');
    // Menor que o stress, o maior cotista não muda nada.
    const small = redemptionCoverage({
      ...base,
      queuedAmount: 0,
      largestHolder: { amount: 5, complete: true },
    });
    expect(small).toMatchObject({ required: 20, driver: 'stress', ok: true });
  });
});

describe('maior cotista do fundo', () => {
  const classes = [
    { classId: 'sr', quotaValue: 10, quotaCount: 1000 },
    { classId: 'sub', quotaValue: 100, quotaCount: 100 },
  ];

  it('soma as classes por pessoa, pela cota de cada classe', () => {
    const r = largestHolder(
      [
        { personId: 'a', classId: 'sr', quotas: 500 },
        { personId: 'a', classId: 'sub', quotas: 10 },
        { personId: 'b', classId: 'sub', quotas: 50 },
      ],
      classes,
    );
    // a: 500 × 10 + 10 × 100 = 6.000; b: 50 × 100 = 5.000.
    expect(r).toEqual({ amount: 6_000, complete: false });
  });

  it('completo só quando toda classe com carteira está coberta', () => {
    const r = largestHolder(
      [
        { personId: 'a', classId: 'sr', quotas: 1000 },
        { personId: 'b', classId: 'sub', quotas: 100 },
      ],
      classes,
    );
    expect(r?.complete).toBe(true);
  });

  it('sem cotista lançado, não há maior cotista', () => {
    expect(largestHolder([], classes)).toBeNull();
    expect(largestHolder([{ personId: 'a', classId: 'sr', quotas: 0 }], classes)).toBeNull();
  });
});

describe('fundo sob pressão', () => {
  const evaluated = redemptionCoverage({
    condominium: 'aberto',
    horizonDays: 0,
    stressPct: 20,
    queuedAmount: 0,
    curve: curve([pos({ kind: 'renda_fixa', marketValue: 100, maturity: '2027-01-01' })]),
  });

  it('cobertura insuficiente, ruptura e caixa abaixo da política são motivos', () => {
    expect(
      pressureReasons({ coverage: evaluated, ruptureDate: '2026-10-01', cashLimit: -1 }),
    ).toEqual(['cobertura_insuficiente', 'ruptura_do_caixa', 'abaixo_da_politica']);
  });

  it('sem política, o caixa não é comparado com nada', () => {
    const closed = { ...evaluated, status: 'nao_se_aplica' as const, ok: null };
    expect(pressureReasons({ coverage: closed, ruptureDate: null, cashLimit: null })).toEqual([]);
  });
});

describe('prazos do regulamento', () => {
  it('em dias corridos, soma direto', () => {
    expect(
      redemptionHorizon({ asOf: AS_OF, quotaDays: 30, settlementDays: 1, dayCount: 'corridos' }),
    ).toBe(31);
  });

  it('em dias úteis, pula fim de semana e feriado (armadilha 15)', () => {
    // 24/09/2026 é quinta: D+1 útil é sexta 25; D+2 útil é segunda 28.
    expect(
      redemptionHorizon({ asOf: AS_OF, quotaDays: 1, settlementDays: 1, dayCount: 'uteis' }),
    ).toBe(4);
  });

  it('sem um dos prazos, não há horizonte', () => {
    expect(
      redemptionHorizon({ asOf: AS_OF, quotaDays: 30, settlementDays: null, dayCount: null }),
    ).toBeNull();
  });

  it('sugere cotização e liquidação a partir do pedido', () => {
    expect(
      suggestDates({
        requestDate: '2026-09-01',
        quotaDays: 30,
        settlementDays: 3,
        dayCount: 'corridos',
      }),
    ).toEqual({ quotationDate: '2026-10-01', settlementDate: '2026-10-04' });
    expect(
      suggestDates({ requestDate: '2026-09-01', quotaDays: 0, settlementDays: 0, dayCount: null }),
    ).toEqual({ quotationDate: '2026-09-01', settlementDate: '2026-09-01' });
  });
});
