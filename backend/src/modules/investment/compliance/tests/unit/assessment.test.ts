import { describe, expect, it } from 'vitest';

import { ruleTemplates } from '@shared/domain/complianceRules';

import {
  assess,
  planBreaches,
  type AssessedCheck,
  type RuleWithClause,
} from '../../utils/assessment';
import { profileOfType } from '../../utils/policy';
import {
  buildPositions,
  type InstrumentInfo,
  type PortfolioLine,
} from '@shared/domain/portfolioPositions';

const line = (over: Partial<PortfolioLine>): PortfolioLine => ({
  block: 'titprivado',
  description: 'Linha',
  isin: null,
  code: null,
  issuerCnpj: null,
  indexer: null,
  marketValue: 0,
  exposure: 'propria',
  instrumentId: null,
  ...over,
});

const templates = (profile: string): RuleWithClause[] =>
  ruleTemplates(profile).map((t) => ({ ...t, clause: null }));

const SECURITIZER = '22610500000188';

const instruments = new Map<string, InstrumentInfo>([
  ['senior-v', { name: 'FII HIGH › Senior V', category: 'cota_fii', issuerCnpj: '11111111000111' }],
  [
    'subordinada',
    { name: 'FII HIGH › Subordinada', category: 'cota_fii', issuerCnpj: '11111111000111' },
  ],
  ['cri-a', { name: 'CRI A', category: 'cri', issuerCnpj: SECURITIZER }],
  ['cri-b', { name: 'CRI B', category: 'cri', issuerCnpj: SECURITIZER }],
  ['spe', { name: 'HIGH DES IMO', category: 'participacao', issuerCnpj: null }],
]);
const issuers = new Map([[SECURITIZER, 'Securitizadora X']]);

const build = (lines: PortfolioLine[], skipIntraFund = false) =>
  buildPositions(lines, instruments, issuers, { skipIntraFund });

describe('da carteira às posições', () => {
  it('a cota de fundo é emissor por classe investida, não por CNPJ', () => {
    const { positions } = build([
      line({
        block: 'cotas',
        instrumentId: 'senior-v',
        marketValue: 30,
        issuerCnpj: '11111111000111',
      }),
      line({
        block: 'cotas',
        instrumentId: 'subordinada',
        marketValue: 25,
        issuerCnpj: '11111111000111',
      }),
    ]);
    expect(positions.map((p) => p.issuer)).toEqual(['cota:senior-v', 'cota:subordinada']);
    const [issuer] = assess({ rules: templates('FII'), positions, netAssets: 100 }).checks;
    // Por CNPJ seriam 55%; por classe, o maior emissor é a Senior V.
    expect(issuer.actual).toBe(30);
    expect(issuer.contributors[0].label).toBe('FII HIGH › Senior V');
  });

  it('o emissor é o do cadastro; o do arquivo só vale sem cadastro', () => {
    const { positions } = build([
      line({ instrumentId: 'cri-a', issuerCnpj: '99999999000199', marketValue: 10 }),
      line({ issuerCnpj: '99999999000199', marketValue: 10 }),
    ]);
    expect(positions.map((p) => p.issuer)).toEqual([SECURITIZER, '99999999000199']);
    expect(positions[0].issuerLabel).toBe('Securitizadora X');
  });

  it('o caixa vira uma linha só', () => {
    const { positions } = build([
      line({ block: 'caixa', marketValue: 5 }),
      line({ block: 'caixa', marketValue: -2 }),
    ]);
    expect(positions).toHaveLength(1);
    expect(positions[0]).toMatchObject({ segment: 'caixa', marketValue: 3 });
  });

  it('o bloco que não está na tabela fica de fora, com aviso, em vez de cair num segmento', () => {
    const built = build([line({ block: 'swap', marketValue: 5 })]);
    expect(built.positions).toHaveLength(0);
    expect(built.unknownBlocks).toEqual(['swap']);
  });

  it('na base "fundo inteiro", a cota de uma classe do próprio fundo fica de fora', () => {
    const lines = [
      line({
        block: 'cotas',
        instrumentId: 'senior-v',
        exposure: 'participacao_intra_fundo',
        marketValue: 40,
      }),
      line({ instrumentId: 'cri-a', marketValue: 10 }),
    ];
    expect(build(lines, true).positions).toHaveLength(1);
    expect(build(lines, true).intraFund).toEqual({ count: 1, value: 40 });
    expect(build(lines, false).positions).toHaveLength(2);
  });
});

describe('avaliação da base', () => {
  it('lotes do mesmo instrumento somam na regra por ativo', () => {
    const { positions } = build([
      line({ instrumentId: 'cri-a', marketValue: 12 }),
      line({ instrumentId: 'cri-a', marketValue: 11 }),
    ]);
    const asset = assess({ rules: templates('FII'), positions, netAssets: 100 }).checks[1];
    expect(asset).toMatchObject({ kind: 'asset_max', actual: 23, status: 'rompida' });
  });

  it('o emissor de CRI é a securitizadora, e o resultado leva a marca', () => {
    const { positions } = build([
      line({ instrumentId: 'cri-a', marketValue: 30 }),
      line({ instrumentId: 'cri-b', marketValue: 25 }),
    ]);
    const [issuer] = assess({ rules: templates('FII'), positions, netAssets: 100 }).checks;
    expect(issuer).toMatchObject({ actual: 55, status: 'rompida', measuresSecuritizer: true });
  });

  it('ativo sem emissor fica fora da regra de emissor, mas a execução avisa (armadilha 2)', () => {
    const { positions } = build([line({ block: 'acoes', instrumentId: 'spe', marketValue: 155 })]);
    const result = assess({ rules: templates('FII'), positions, netAssets: 200 });
    expect(result.checks[0]).toMatchObject({ kind: 'issuer_max', actual: 0, status: 'ok' });
    expect(result.warnings.map((w) => w.kind)).toEqual(['sem_emissor']);
    expect(result.warnings[0]).toMatchObject({ count: 1, value: 155 });
  });

  it('com PL zero a regra não se aplica, em vez de passar com 0% (armadilha 8)', () => {
    const result = assess({ rules: templates('FII'), positions: [], netAssets: 0 });
    expect(result.checks.every((c) => c.status === 'nao_se_aplica' && c.actual === null)).toBe(
      true,
    );
    expect(result.breaches).toBe(0);
    expect(result.warnings[0].kind).toBe('sem_pl');
  });

  it('carteira maior que o PL da base vira aviso (a Subordinada do FII HIGH dava 419,6%)', () => {
    const { positions } = build([line({ block: 'acoes', instrumentId: 'spe', marketValue: 155 })]);
    const result = assess({ rules: templates('FII'), positions, netAssets: 36.9 });
    expect(result.warnings.map((w) => w.kind)).toContain('carteira_maior_que_a_base');
  });

  it('o FIDC abaixo de 50% em crédito é o único rompimento bloqueante dos modelos', () => {
    const { positions } = build([
      line({ instrumentId: 'cri-a', marketValue: 10 }),
      line({ block: 'cotas', instrumentId: 'senior-v', marketValue: 15 }),
    ]);
    const result = assess({ rules: templates('FIDC'), positions, netAssets: 100 });
    expect(result.checks[0]).toMatchObject({ kind: 'segment_min', actual: 10, status: 'rompida' });
    expect(result).toMatchObject({ breaches: 1, blocking: 1 });
  });
});

describe('perfil sugerido pela ficha', () => {
  it('o 374 não separa FIAGRO de FII; o tipo fora da tabela cai em "outro" (armadilha 5)', () => {
    expect(profileOfType('348')).toBe('FIDC');
    expect(profileOfType('1353')).toBe('FII');
    expect(profileOfType('374')).toBe('FII');
    expect(profileOfType('331')).toBe('FIM');
    expect(profileOfType('431')).toBe('outro');
    expect(profileOfType(null)).toBe('outro');
  });
});

describe('rompimentos de uma execução', () => {
  const check = (ruleKey: string, status: AssessedCheck['status']): AssessedCheck => ({
    ruleKey,
    name: ruleKey,
    kind: 'issuer_max',
    target: null,
    limitPct: 20,
    direction: 'max',
    severity: 'alerta',
    source: 'interno',
    clause: null,
    template: true,
    actual: status === 'rompida' ? 30 : 10,
    status,
    contributors: [],
    measuresSecuritizer: false,
  });
  const known = (over: Partial<Parameters<typeof planBreaches>[0][number]>) => ({
    id: 'b1',
    ruleKey: 'emissor',
    status: 'aberto',
    lastDate: '2026-09-24',
    exceptionUntil: null,
    ...over,
  });
  const dates = { baseDate: '2026-09-25', today: '2026-11-13' };

  it('a regra rompida sem rompimento conhecido abre um', () => {
    const plan = planBreaches([], [check('emissor', 'rompida'), check('ativo', 'ok')], dates);
    expect(plan.open.map((c) => c.ruleKey)).toEqual(['emissor']);
    expect(plan.keep).toEqual([]);
    expect(plan.resolve).toEqual([]);
  });

  it('o rompimento que continua não abre outro: é o mesmo, com "desde quando"', () => {
    const plan = planBreaches([known({})], [check('emissor', 'rompida')], dates);
    expect(plan.open).toEqual([]);
    expect(plan.keep).toMatchObject([{ id: 'b1', expired: false }]);
  });

  it('a regra que voltou ao limite resolve o rompimento', () => {
    const plan = planBreaches([known({})], [check('emissor', 'ok')], dates);
    expect(plan.resolve).toEqual(['b1']);
  });

  it('a carteira anterior à última vista não resolve nada', () => {
    const plan = planBreaches([known({ lastDate: '2026-09-30' })], [check('emissor', 'ok')], dates);
    expect(plan.resolve).toEqual([]);
  });

  it('a exceção válida segura o rompimento fora da fila; vencida, ele volta', () => {
    const valid = known({ status: 'excecao', exceptionUntil: '2026-12-31' });
    const expired = known({ status: 'excecao', exceptionUntil: '2026-11-12' });
    const broken = [check('emissor', 'rompida')];
    expect(planBreaches([valid], broken, dates).keep[0].expired).toBe(false);
    expect(planBreaches([expired], broken, dates).keep[0].expired).toBe(true);
  });

  it('a regra que não se aplica (PL zero) resolve o rompimento que havia', () => {
    const plan = planBreaches([known({})], [check('emissor', 'nao_se_aplica')], dates);
    expect(plan.resolve).toEqual(['b1']);
  });
});
