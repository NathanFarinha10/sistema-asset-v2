import { describe, expect, it } from 'vitest';

import type {
  AssetByTerm,
  Coverage,
  FundRow,
  LiquidityResult,
  Redemption,
} from '../../schemas/liquidity.schemas';
import {
  buildCancelReason,
  buildPolicyBody,
  buildProfileBody,
  buildRedemptionBody,
  coverageChip,
  definedByLabel,
  filterRedemptions,
  formatPct,
  formatRatio,
  fullLiquidityText,
  initialPolicyForm,
  initialProfileForm,
  initialRedemptionForm,
  isOverdueRedemption,
  natureOptions,
  parseDecimal,
  parseSituationFilter,
  parseTab,
  pressureChip,
  redemptionQueueHref,
  runSummary,
  sealFor,
  selectAssets,
  sortFunds,
  sortPolicies,
  sortRedemptions,
  stepAt,
  stepLabel,
  summarize,
  termLabel,
  toInputNumber,
} from '../../utils/liquidity';

const coverage = (over: Partial<Coverage>): Coverage => ({
  situacao: 'avaliada',
  nota: null,
  prazo_dias: 30,
  stress_pct: 20,
  stress_valor: 100,
  fila_no_prazo: 0,
  exigido: 100,
  liquidavel: 125,
  razao: 1.25,
  cobre: true,
  ...over,
});

const result = (over: {
  coverage?: Partial<Coverage>;
  pressure?: boolean;
  cash?: number;
}): LiquidityResult => ({
  carteiras: [],
  curva: {
    ativos: 1000,
    pl: 500,
    caixa_de_hoje: over.cash ?? 100,
    origem_do_caixa: 'carteira',
    pontos: [],
    degraus: [],
    iliquido: null,
    liquidez_total_em: null,
    cotas_no_prazo_padrao: 0,
    ativos_por_prazo: [],
  },
  cobertura: coverage(over.coverage ?? {}),
  caixa: { escada: [], meses: [] },
  pressao: { sob_pressao: over.pressure ?? false, motivos: [], criterio: null },
  avisos: [],
});

const fund = (name: string, planned: number, run: ReturnType<typeof result> | null): FundRow => ({
  fundo_id: name,
  fundo: name,
  classes: [],
  condominio: null,
  prazo_cotizacao: null,
  prazo_liquidacao: null,
  contagem_de_dias: null,
  falta_no_cadastro: [],
  resgates_previstos: planned,
  ultima_execucao: run
    ? {
        id: `run-${name}`,
        data: '2026-11-13',
        data_da_carteira: '2026-11-12',
        em: null,
        pl: 500,
        sob_pressao: run.pressao.sob_pressao,
        resultado: run,
      }
    : null,
});

const redemption = (over: Partial<Redemption>): Redemption => ({
  id: 'r',
  fundo_id: 'f',
  classe_id: null,
  tipo: 'resgate',
  cliente: 'Cliente',
  codigo_pco: null,
  data_do_pedido: null,
  data_de_cotizacao: null,
  data_de_liquidacao: '2026-12-01',
  cotas: null,
  resgate_total: false,
  valor: 1000,
  situacao: 'previsto',
  observacao: null,
  criado_em: null,
  fechado_em: null,
  nota_do_fechamento: null,
  criado_por: null,
  fechado_por: null,
  ...over,
});

const asset = (over: Partial<AssetByTerm>): AssetByTerm => ({
  chave: 'a',
  nome: 'Ativo',
  natureza: 'credito',
  natureza_nome: 'Crédito',
  valor: 10,
  regra: 'giro',
  regra_nome: 'Pelo giro diário',
  dia: 0,
  iliquido: 0,
  ...over,
});

describe('parseTab', () => {
  it('lê a aba da URL e cai em fundos', () => {
    expect(parseTab('perfis')).toBe('perfis');
    expect(parseTab('outra')).toBe('fundos');
    expect(parseTab(null)).toBe('fundos');
  });

  it('o link antigo da aba resgates cai em fundos', () => {
    expect(parseTab('resgates')).toBe('fundos');
  });
});

describe('fila de resgates no Passivo', () => {
  it('monta o link do fundo', () => {
    expect(redemptionQueueHref('f 1')).toBe('/operacao/backoffice/passivo?aba=fila&fundo=f%201');
  });
});

describe('definedByLabel', () => {
  it('diz quem define o exigido', () => {
    expect(definedByLabel('stress')).toBe('o exigido é o stress');
    expect(definedByLabel('fila')).toBe('o exigido é a fila');
    expect(definedByLabel('maior_cotista')).toBe('o exigido é o maior cotista');
  });

  it('execução antiga ou valor desconhecido não tem texto', () => {
    expect(definedByLabel(undefined)).toBeNull();
    expect(definedByLabel(null)).toBeNull();
    expect(definedByLabel('outro')).toBeNull();
  });
});

describe('formatação', () => {
  it('percentual com 1 casa e vírgula, sem multiplicar por 100', () => {
    expect(formatPct(56.4873)).toBe('56,5%');
    expect(formatPct(287.8994)).toBe('287,9%');
    expect(formatPct(null)).toBe('—');
  });

  it('razão com 2 casas e o sinal de vezes', () => {
    expect(formatRatio(1.25)).toBe('1,25×');
    expect(formatRatio(undefined)).toBe('—');
  });

  it('rótulo do degrau', () => {
    expect(stepLabel(0)).toBe('D0');
    expect(stepLabel(1)).toBe('D+1');
    expect(stepLabel(30)).toBe('D+30');
    expect(stepLabel(360)).toBe('D+360');
  });

  it('prazo do ativo sem dia é ilíquido', () => {
    expect(termLabel(null)).toBe('ilíquido');
    expect(termLabel(0)).toBe('D0');
    expect(termLabel(5)).toBe('D+5');
  });

  it('dia de liquidez total ou "não chega a 100%"', () => {
    expect(fullLiquidityText(null)).toBe('não chega a 100%');
    expect(fullLiquidityText(90)).toBe('D+90 (90 dias)');
  });

  it('número digitado em pt-BR ou com ponto', () => {
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('20,5')).toBe(20.5);
    expect(parseDecimal('20.5')).toBe(20.5);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(toInputNumber(1234.5)).toBe('1234,50');
  });

  it('selo do catálogo de métricas', () => {
    expect(sealFor('Gerencial')).toBe('managerial');
    expect(sealFor('desconhecido')).toBeNull();
  });
});

describe('stepAt', () => {
  it('acha o degrau pelo dia', () => {
    const steps = [
      { dias: 0, valor: 1, pct_pl: 10, pct_ativos: 5 },
      { dias: 30, valor: 2, pct_pl: 20, pct_ativos: 10 },
    ];
    expect(stepAt(steps, 30)?.valor).toBe(2);
    expect(stepAt(steps, 90)).toBeNull();
  });
});

describe('coverageChip', () => {
  it('cobre é neutro; não cobre é terracota', () => {
    expect(coverageChip(coverage({ cobre: true }))).toEqual({ tone: 'neutral', label: 'cobre' });
    expect(coverageChip(coverage({ cobre: false }))).toEqual({
      tone: 'alert',
      label: 'não cobre',
    });
  });

  it('fundo fechado é discreto; cadastro incompleto é terracota suave', () => {
    expect(coverageChip(coverage({ situacao: 'nao_se_aplica', cobre: null }))).toEqual({
      tone: 'muted',
      label: 'fundo fechado',
    });
    expect(coverageChip(coverage({ situacao: 'nao_avaliada', cobre: null }))).toEqual({
      tone: 'soft',
      label: 'cadastro incompleto',
    });
  });

  it('sem execução, sem avaliação', () => {
    expect(coverageChip(null).label).toBe('sem avaliação');
  });
});

describe('pressureChip', () => {
  it('só existe sob pressão, em terracota', () => {
    expect(pressureChip(true)).toEqual({ tone: 'alert', label: 'sob pressão' });
    expect(pressureChip(false)).toBeNull();
  });
});

describe('sortFunds e summarize', () => {
  const rows = [
    fund('Zeta', 0, result({})),
    fund('Alfa', 0, null),
    fund('Beta', 2, result({ coverage: { cobre: false } })),
    fund('Gama', 1, result({ pressure: true, cash: 50 })),
    fund('Delta', 0, result({ coverage: { situacao: 'nao_avaliada', cobre: null } })),
  ];

  it('sob pressão primeiro, depois não cobre, depois o resto, sem avaliação por último', () => {
    expect(sortFunds(rows).map((row) => row.fundo)).toEqual([
      'Gama',
      'Beta',
      'Delta',
      'Zeta',
      'Alfa',
    ]);
  });

  it('só conta e soma o que veio gravado', () => {
    expect(summarize(rows)).toEqual({
      evaluated: 4,
      underPressure: 1,
      notAssessed: 1,
      plannedRedemptions: 3,
      cashToday: 350,
    });
  });
});

describe('runSummary', () => {
  it('resume a avaliação', () => {
    expect(
      runSummary({ avaliados: 5, sem_carteira: 0, sob_pressao: 1, pendencias_de_cadastro: 2 })
    ).toBe('5 fundos avaliados, 1 sob pressão, 2 pendências de cadastro abertas.');
  });

  it('avisa quando há fundo sem carteira', () => {
    expect(
      runSummary({ avaliados: 5, sem_carteira: 2, sob_pressao: 0, pendencias_de_cadastro: 0 })
    ).toContain('2 sem carteira.');
  });
});

describe('ativos por prazo', () => {
  const assets = [
    asset({ chave: 'a', valor: 10 }),
    asset({ chave: 'b', valor: 30, natureza_nome: 'Cotas' }),
    asset({ chave: 'c', valor: 20 }),
  ];

  it('os maiores primeiro, cortados no limite até ver todos', () => {
    expect(selectAssets(assets, '', false, 2).rows.map((row) => row.chave)).toEqual(['b', 'c']);
    const all = selectAssets(assets, '', true, 2);
    expect(all.rows).toHaveLength(3);
    expect(all.total).toBe(3);
  });

  it('filtra por natureza e conta o que passou pelo filtro', () => {
    const only = selectAssets(assets, 'Crédito', false);
    expect(only.rows.map((row) => row.chave)).toEqual(['c', 'a']);
    expect(only.total).toBe(2);
  });

  it('lista as naturezas sem repetir', () => {
    expect(natureOptions(assets)).toEqual(['Cotas', 'Crédito']);
  });
});

describe('resgates', () => {
  const rows = [
    redemption({ id: '1', data_de_liquidacao: '2026-12-10', cliente: 'B' }),
    redemption({ id: '2', data_de_liquidacao: '2026-11-01', cliente: 'A', situacao: 'liquidado' }),
    redemption({ id: '3', data_de_liquidacao: '2026-12-10', cliente: 'A' }),
  ];

  it('previstos por padrão', () => {
    expect(parseSituationFilter(null)).toBe('previsto');
    expect(parseSituationFilter('liquidado')).toBe('liquidado');
    expect(parseSituationFilter('xyz')).toBe('previsto');
  });

  it('filtra por situação; "todos" não filtra', () => {
    expect(filterRedemptions(rows, 'previsto').map((row) => row.id)).toEqual(['1', '3']);
    expect(filterRedemptions(rows, 'todos')).toHaveLength(3);
  });

  it('ordena pela liquidação e, no empate, pelo cliente', () => {
    expect(sortRedemptions(rows).map((row) => row.id)).toEqual(['2', '3', '1']);
  });

  it('atraso é previsto com liquidação no passado', () => {
    const late = redemption({ data_de_liquidacao: '2026-11-01' });
    expect(isOverdueRedemption(late, '2026-11-13')).toBe(true);
    expect(
      isOverdueRedemption(redemption({ data_de_liquidacao: '2026-11-13' }), '2026-11-13')
    ).toBe(false);
    expect(isOverdueRedemption({ ...late, situacao: 'liquidado' }, '2026-11-13')).toBe(false);
  });
});

describe('buildRedemptionBody', () => {
  const filled = {
    ...initialRedemptionForm(),
    client: ' Maria ',
    settlement: '2026-12-01',
    value: '1.500,00',
  };

  it('monta o corpo com números e nulos', () => {
    const built = buildRedemptionBody('f1', filled);
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body).toMatchObject({
        fundo_id: 'f1',
        classe_id: null,
        tipo: 'resgate',
        cliente: 'Maria',
        codigo_pco: null,
        data_do_pedido: null,
        data_de_cotizacao: null,
        data_de_liquidacao: '2026-12-01',
        cotas: null,
        resgate_total: false,
        valor: 1500,
        observacao: null,
      });
    }
  });

  it('recusa sem cliente, sem liquidação ou com valor inválido', () => {
    expect(buildRedemptionBody('f1', { ...filled, client: '' })).toEqual({
      ok: false,
      message: 'Informe o cliente.',
    });
    expect(buildRedemptionBody('f1', { ...filled, settlement: '' }).ok).toBe(false);
    expect(buildRedemptionBody('f1', { ...filled, value: '' })).toEqual({
      ok: false,
      message: 'Informe o valor.',
    });
    expect(buildRedemptionBody('f1', { ...filled, value: '0' })).toEqual({
      ok: false,
      message: 'O valor precisa ser maior que zero.',
    });
  });

  it('cotas que não são número não passam em silêncio', () => {
    expect(buildRedemptionBody('f1', { ...filled, shares: 'abc' }).ok).toBe(false);
  });
});

describe('buildPolicyBody', () => {
  const filled = { ...initialPolicyForm('2026-11-13'), minPct: '5', note: 'Política do comitê' };

  it('monta o corpo, com caixa manual vazio como nulo', () => {
    const built = buildPolicyBody('f1', filled);
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body).toEqual({
        fundo_id: 'f1',
        caixa_minimo_pct: 5,
        caixa_manual: null,
        considerar_plano: false,
        nota: 'Política do comitê',
        vigencia_desde: '2026-11-13',
      });
    }
  });

  it('exige o caixa mínimo entre 0 e 100 e a nota', () => {
    expect(buildPolicyBody('f1', { ...filled, minPct: '120' }).ok).toBe(false);
    expect(buildPolicyBody('f1', { ...filled, minPct: '' }).ok).toBe(false);
    expect(buildPolicyBody('f1', { ...filled, note: ' ' }).ok).toBe(false);
  });
});

describe('buildProfileBody', () => {
  const base = { ...initialProfileForm('2026-11-13'), note: 'Regulamento da cota' };

  it('aceita só o prazo, inclusive zero', () => {
    const built = buildProfileBody('i1', { ...base, term: '0' });
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.body.prazo_de_resgate).toBe(0);
      expect(built.body.giro_diario).toBeNull();
    }
  });

  it('exige ao menos o giro ou o prazo', () => {
    expect(buildProfileBody('i1', base)).toEqual({
      ok: false,
      message: 'Informe o giro diário, o prazo de resgate ou os dois.',
    });
  });

  it('exige a nota', () => {
    expect(buildProfileBody('i1', { ...base, term: '30', note: '' }).ok).toBe(false);
  });
});

describe('formulários curtos', () => {
  it('o cancelamento pede motivo', () => {
    expect(buildCancelReason('  ').ok).toBe(false);
    expect(buildCancelReason(' Cliente desistiu ')).toEqual({
      ok: true,
      reason: 'Cliente desistiu',
    });
  });

  it('a política mais nova vem primeiro', () => {
    expect(
      sortPolicies([{ vigencia_desde: '2026-01-01' }, { vigencia_desde: '2026-06-01' }])
    ).toEqual([{ vigencia_desde: '2026-06-01' }, { vigencia_desde: '2026-01-01' }]);
  });
});
