import { describe, expect, it } from 'vitest';

import {
  computeComposition,
  computeInsights,
  computeMaturities,
  computeRateSummary,
  fundProfile,
  rateFamily,
  segmentOf,
  type AnalysisLine,
} from '../../utils/fundAnalysis';

// Os casos vêm de `pagina-fundo-caracterizacao.test.ts` (pacote pagina-fundo), adaptados às
// linhas da carteira da plataforma nova.
const line = (o: Partial<AnalysisLine>): AnalysisLine => ({
  block: 'titprivado',
  category: null,
  description: 'X',
  code: null,
  issuerCnpj: null,
  issuerLabel: null,
  indexer: null,
  maturity: null,
  marketValue: 0,
  notional: 0,
  operation: null,
  provisionPct: null,
  riskLevel: null,
  fields: {},
  ...o,
});

describe('perfil e segmento', () => {
  it('perfil pelo tipo ANBIMA: 431 e Fiagro não têm perfil próprio', () => {
    expect(fundProfile('348')).toBe('FIDC');
    expect(fundProfile('374')).toBe('FII');
    expect(fundProfile('1353')).toBe('FII');
    expect(fundProfile('331')).toBe('MULTIMERCADO');
    expect(fundProfile('431')).toBe('OUTRO');
    expect(fundProfile(null)).toBe('OUTRO');
  });

  it('o segmento é o da categoria do cadastro; sem cadastro, o do bloco', () => {
    expect(segmentOf({ block: 'cotas', category: null })).toBe('fundos');
    expect(segmentOf({ block: 'titprivado', category: 'cota_fidc' })).toBe('fundos');
    expect(segmentOf({ block: 'desconhecido', category: null })).toBeNull();
  });
});

describe('Análise › Composição', () => {
  it('PDD estimada = valor × % de provisão do XML; média sobre o crédito (regra 12)', () => {
    const a = computeComposition(
      [
        line({ marketValue: 1_000_000, provisionPct: 10, issuerCnpj: 'A' }),
        line({ marketValue: 3_000_000, issuerCnpj: 'B' }),
        line({ block: 'caixa', marketValue: 1_000_000 }),
      ],
      5_000_000,
      '348',
    );
    expect(a.profile).toBe('FIDC');
    expect(a.credit.exposure).toBe(4_000_000);
    expect(a.credit.pctPl).toBeCloseTo(80);
    expect(a.credit.pddEstimated).toBeCloseTo(100_000);
    expect(a.credit.pddPctCredit).toBeCloseTo(2.5);
    expect(a.credit.provisionedPctCredit).toBeCloseTo(25);
    expect(a.issuers.largestPctPl).toBeCloseTo(60);
    expect(a.issuers.count).toBe(2);
  });

  it('ativo sem emissor não entra na concentração; a memória sem PDD fica marcada', () => {
    // Real Estate Related FIDC (memória de cálculo): crédito sem emissor e sem % de provisão.
    const a = computeComposition([line({ marketValue: 9_187_571.56 })], 10_609_941.71, '348');
    expect(a.issuers.count).toBe(0);
    expect(a.issuers.largestPctPl).toBe(0);
    expect(a.credit.pctPl).toBeCloseTo(86.59, 2);
    expect(a.gaps).toEqual({ creditWithoutProvisionData: true, creditWithoutIssuer: 1 });
  });

  it('derivativos: exposição bruta sem caixa nem aluguel; vendido pelo nocional (regra 13)', () => {
    const d = computeComposition(
      [
        line({ block: 'acoes', marketValue: 1_000, notional: 1_000, operation: 'C' }),
        line({ block: 'acoes', marketValue: -300, notional: 300, operation: 'V' }),
        line({ block: 'acoes', marketValue: 0, notional: 500, operation: 'T' }),
        line({ block: 'caixa', marketValue: 200, notional: 200 }),
      ],
      1_000,
      '331',
    ).derivatives;
    expect(d.grossExposure).toBe(1_300);
    expect(d.netExposure).toBe(700);
    expect(d.shortValue).toBe(300);
    expect(d.lendingNotional).toBe(500);
    expect(d.lendingPctPl).toBe(50);
    expect(d.hasAny).toBe(true);
  });
});

describe('Análise › Vencimentos', () => {
  it('faixas por dias corridos; prazo médio só dos não vencidos (regra 14)', () => {
    const m = computeMaturities(
      [
        line({ maturity: '2026-12-31', marketValue: 100 }),
        line({ maturity: '2030-01-01', marketValue: 300 }),
        line({ maturity: '2026-01-01', marketValue: 50 }),
        line({ maturity: null, marketValue: 1_000 }),
        line({ block: 'caixa', marketValue: 999 }),
      ],
      [],
      '2026-09-25',
    );
    expect(m.overdueValue).toBe(50);
    expect(m.noMaturityValue).toBe(1_000);
    expect(m.buckets.find((b) => b.key === 'ate_6m')?.value).toBe(100);
    expect(m.buckets.find((b) => b.key === '2_5a')?.value).toBe(300);
    expect(m.weightedAvgTermDays).toBe(Math.round((100 * 97 + 300 * 1194) / 400));
  });

  it('carteira sem vencimento (memória de cálculo) não tem prazo médio', () => {
    const m = computeMaturities([line({ marketValue: 9_531_652.21 })], [], '2026-09-25');
    expect(m.weightedAvgTermDays).toBeNull();
    expect(m.noMaturityValue).toBe(9_531_652.21);
  });

  it('o fluxo das provisões datadas separa o que vem a receber e a pagar', () => {
    const m = computeMaturities(
      [],
      [
        { code: '1', direction: 'C', date: '2026-10-01', value: 10 },
        { code: '2', direction: 'D', date: '2026-10-02', value: 4 },
        { code: '3', direction: 'C', date: '2026-09-01', value: 99 },
        { code: '4', direction: 'C', date: null, value: 7 },
      ],
      '2026-09-25',
    );
    expect(m.cashflow).toHaveLength(3);
    expect(m.receivable).toBe(10);
    expect(m.payable).toBe(4);
  });
});

describe('taxa média por família (regra 15)', () => {
  it('ponderada pelo valor, com o rótulo da tela', () => {
    const r = computeRateSummary([
      line({ indexer: 'IAP', fields: { coupom: '7' }, marketValue: 100 }),
      line({ indexer: 'IAP', fields: { coupom: '9' }, marketValue: 300 }),
      line({ indexer: 'DI1', fields: { percindex: '110', coupom: '0' }, marketValue: 100 }),
    ]);
    expect(r.headline).toBe('IPCA + 8,50%');
    expect(r.families.map((f) => f.label)).toContain('110,00% do CDI');
  });

  it('o CDI se divide em "% do CDI" e "CDI + spread"', () => {
    expect(rateFamily('DI1', null, 108)).toBe('cdi_pct');
    expect(rateFamily('DI1', 3.96, 100)).toBe('cdi_spread');
  });

  it('a taxa implausível fica fora da média e aparece listada (HGI ATIV: era "146,44%")', () => {
    const r = computeRateSummary([
      line({
        description: 'CRI 23E2052806',
        fields: { coupom: '107.40' },
        indexer: 'IAP',
        marketValue: 1_050_053.73,
      }),
      line({
        description: 'CRI 22J1206765',
        fields: { coupom: '167.75' },
        indexer: 'IAP',
        marketValue: 1_924_207.88,
      }),
    ]);
    expect(r.headline).toBeNull();
    expect(r.excluded.map((e) => e.description)).toEqual(['CRI 23E2052806', 'CRI 22J1206765']);
  });
});

describe('Análise › indicadores que seguem a carteira', () => {
  // DAMA em 03/11/2026: só cotas de outros FIIs, listadas (bloco de ações) e não listadas (bloco de
  // cotas, com o ISIN de preenchimento).
  const fundOfFunds = [
    line({
      block: 'acoes',
      category: 'cota_fundo',
      description: 'ARRI11',
      code: 'ARRI11',
      marketValue: 4_000_000,
    }),
    line({
      block: 'acoes',
      category: 'cota_fundo',
      description: 'TGAR11',
      code: 'TGAR11',
      marketValue: 2_000_000,
    }),
    line({
      block: 'cotas',
      description: 'BR0000000000',
      issuerCnpj: '41778415000178',
      issuerLabel: 'Fundo Investido Alfa',
      marketValue: 3_000_000,
    }),
    line({ block: 'caixa', description: 'Caixa', marketValue: 1_000_000 }),
  ];

  it('a carteira de cotas de fundos é lida como de fundos, e não como de crédito', () => {
    const a = computeInsights(fundOfFunds, [], 10_000_000);
    expect(a.character.key).toBe('fundos');
    expect(a.character.pctPl).toBeCloseTo(90);
    expect(a.credit).toBeNull();
    expect(a.realEstate).toBeNull();
    expect(a.funds?.count).toBe(3);
    expect(a.funds?.pctPl).toBeCloseTo(90);
  });

  it('separa as cotas listadas das não listadas e nomeia a cota de ISIN de preenchimento pelo emissor', () => {
    const a = computeInsights(fundOfFunds, [], 10_000_000);
    expect(a.funds?.listedValue).toBe(6_000_000);
    expect(a.funds?.unlistedValue).toBe(3_000_000);
    expect(a.funds?.listedPctFunds).toBeCloseTo(66.67, 2);
    expect(a.funds?.holdings.map((h) => h.description)).toEqual([
      'ARRI11',
      'Fundo Investido Alfa',
      'TGAR11',
    ]);
    // Sem ficha de gestor no cadastro, a tela precisa saber quantas faltam.
    expect(a.funds?.withoutManager).toBe(3);
    expect(a.funds?.byManager).toEqual([]);
  });

  it('o gestor e o segmento do cadastro agrupam os fundos investidos', () => {
    const a = computeInsights(
      [
        line({
          block: 'cotas',
          category: 'cota_fii',
          description: 'A',
          marketValue: 6_000_000,
          profile: { gestor: 'Gestora X', segmento: 'Papel' },
        }),
        line({
          block: 'cotas',
          category: 'cota_fii',
          description: 'B',
          marketValue: 3_000_000,
          profile: { gestor: 'Gestora X', segmento: 'Logística' },
        }),
        line({ block: 'cotas', category: 'cota_fii', description: 'C', marketValue: 1_000_000 }),
      ],
      [],
      10_000_000,
    );
    expect(a.funds?.byManager).toMatchObject([{ label: 'Gestora X', value: 9_000_000, count: 2 }]);
    expect(a.funds?.bySegment.map((b) => b.label)).toEqual(['Papel', 'Logística']);
    expect(a.funds?.withoutManager).toBe(1);
  });

  it('concentração por ativo, sem o caixa: top 1, top 5 e o número efetivo de ativos', () => {
    const a = computeInsights(fundOfFunds, [], 10_000_000);
    expect(a.concentration.top1PctPl).toBeCloseTo(40);
    expect(a.concentration.top5PctPl).toBeCloseTo(90);
    // Pesos 4/9, 3/9 e 2/9: HHI = (16 + 9 + 4) / 81.
    expect(a.concentration.hhi).toBeCloseTo(29 / 81, 8);
    expect(a.concentration.effectiveCount).toBeCloseTo(81 / 29, 8);
    expect(a.concentration.positions[0]).toMatchObject({
      description: 'ARRI11',
      type: 'Cotas de fundos',
    });
  });

  it('liquidez imediata: caixa, títulos públicos e cotas e ações listadas; cobertura do a pagar', () => {
    const a = computeInsights(
      [...fundOfFunds, line({ block: 'titpublico', description: 'LFT', marketValue: 500_000 })],
      [
        { code: '1', direction: 'D', date: null, value: 600_000 },
        { code: '2', direction: 'D', date: '2026-12-01', value: 400_000 },
        { code: '3', direction: 'C', date: null, value: 50_000 },
      ],
      10_500_000,
    );
    expect(a.liquidity).toMatchObject({
      cash: 1_000_000,
      publicSecurities: 500_000,
      listed: 6_000_000,
      immediate: 7_500_000,
      payable: 1_000_000,
      receivable: 50_000,
    });
    expect(a.liquidity.immediatePctPl).toBeCloseTo(71.43, 2);
    expect(a.liquidity.coverage).toBeCloseTo(7.5);
  });

  it('sem a pagar não há cobertura; o vendido e o aluguel não entram como posição', () => {
    const a = computeInsights(
      [
        line({ block: 'acoes', description: 'PETR4', marketValue: 1_000_000 }),
        line({ block: 'acoes', description: 'VALE3', marketValue: -500_000, operation: 'V' }),
        line({
          block: 'acoes',
          description: 'Aluguel',
          marketValue: 0,
          operation: 'T',
          notional: 300_000,
        }),
      ],
      [],
      1_000_000,
    );
    expect(a.liquidity.coverage).toBeNull();
    expect(a.concentration.positions).toHaveLength(1);
  });

  it('devedores: o CNPJ junta o que o cadastro grafou de dois jeitos; sem devedor fica contado', () => {
    const a = computeInsights(
      [
        line({
          category: 'cri',
          description: 'CRI 1',
          marketValue: 4_000_000,
          profile: {
            devedor: 'Construtora Alfa S.A.',
            devedor_cnpj: '12.345.678/0001-90',
            rating_nota: 'aa',
          },
        }),
        line({
          category: 'cri',
          description: 'CRI 2',
          marketValue: 2_000_000,
          profile: { devedor: 'Alfa Construtora', devedor_cnpj: '12345678000190' },
        }),
        line({
          category: 'cci',
          description: 'CCI 1',
          marketValue: 1_000_000,
          profile: { devedor: 'Maria da Silva' },
        }),
        line({ category: 'ccb', description: 'CCB 1', marketValue: 3_000_000 }),
      ],
      [],
      10_000_000,
    );
    expect(a.character.key).toBe('credito');
    expect(a.credit?.debtors.count).toBe(2);
    expect(a.credit?.debtors.top[0]).toMatchObject({
      cnpj: '12345678000190',
      value: 6_000_000,
      assets: 2,
    });
    expect(a.credit?.debtors.largestPctPl).toBeCloseTo(60);
    expect(a.credit?.debtors.withoutDebtor).toEqual({ count: 1, value: 3_000_000 });
    expect(a.credit?.byRating.map((b) => b.label)).toContain('AA');
    expect(a.credit?.byRating.map((b) => b.label)).toContain('Sem rating');
  });

  it('o nome do devedor sem CNPJ agrupa sem acento nem caixa', () => {
    const a = computeInsights(
      [
        line({ category: 'cci', marketValue: 1_000_000, profile: { devedor: 'João  da Silva' } }),
        line({ category: 'cci', marketValue: 1_000_000, profile: { devedor: 'JOAO DA SILVA' } }),
      ],
      [],
      2_000_000,
    );
    expect(a.credit?.debtors.count).toBe(1);
    expect(a.credit?.debtors.top[0].assets).toBe(2);
  });

  it('imóveis por empreendimento, com as unidades, a área e as cidades do cadastro', () => {
    const a = computeInsights(
      [
        line({
          block: 'imoveis',
          category: 'imovel',
          marketValue: 1_000_000,
          profile: {
            empreendimento: 'Bella',
            cidade: 'Itumbiara',
            area_total: 80,
            tipo_unidade: 'Apartamento',
          },
        }),
        line({
          block: 'imoveis',
          category: 'imovel',
          marketValue: 1_500_000,
          profile: {
            empreendimento: 'Bella',
            cidade: 'Itumbiara',
            area_total: '120,5',
            tipo_unidade: 'Apartamento',
          },
        }),
        line({ block: 'imoveis', category: 'imovel', marketValue: 500_000 }),
      ],
      [],
      4_000_000,
    );
    expect(a.character.key).toBe('imoveis');
    expect(a.realEstate?.units).toBe(3);
    expect(a.realEstate?.byDevelopment[0]).toMatchObject({
      label: 'Bella',
      units: 2,
      value: 2_500_000,
      cities: ['Itumbiara'],
    });
    expect(a.realEstate?.byDevelopment[0].area).toBeCloseTo(200.5);
    expect(a.realEstate?.byDevelopment[1].label).toBe('Sem empreendimento no cadastro');
  });

  it('sem segmento acima de metade dos ativos, a carteira é mista', () => {
    const a = computeInsights(
      [
        line({ block: 'titprivado', marketValue: 4_000_000 }),
        line({ block: 'cotas', marketValue: 3_000_000 }),
        line({ block: 'acoes', marketValue: 3_000_000 }),
      ],
      [],
      10_000_000,
    );
    expect(a.character).toEqual({ key: 'misto', pctPl: 0 });
  });

  it('carteira vazia não quebra', () => {
    const a = computeInsights([], [], 0);
    expect(a.character.key).toBe('misto');
    expect(a.concentration.effectiveCount).toBe(0);
    expect(a.byType).toEqual([]);
    expect(a.funds).toBeNull();
  });
});
