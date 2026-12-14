import { describe, expect, it } from 'vitest';

import type { AssetByTerm, Coverage } from '../../schemas/liquidity.schemas';
import {
  buildPolicyBody,
  buildProfileBody,
  coverageChip,
  definedByLabel,
  formatPct,
  formatRatio,
  fullLiquidityText,
  initialPolicyForm,
  initialProfileForm,
  movementsHref,
  natureOptions,
  parseDecimal,
  parseSharePct,
  pressureChip,
  runSummary,
  selectAssets,
  sortPolicies,
  stepAt,
  stepLabel,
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

describe('fila de resgates nas Movimentações', () => {
  it('monta o link das movimentações do fundo', () => {
    expect(movementsHref('f 1')).toBe('/operacao/fundos/f%201/carteira/movimentacoes');
  });
});

describe('parseSharePct', () => {
  it('aceita de 1 a 100, com vírgula ou ponto, e recusa o resto', () => {
    expect(parseSharePct('20')).toBe(20);
    expect(parseSharePct('12,5')).toBe(12.5);
    expect(parseSharePct('100')).toBe(100);
    expect(parseSharePct('0')).toBeNull();
    expect(parseSharePct('101')).toBeNull();
    expect(parseSharePct('')).toBeNull();
    expect(parseSharePct('abc')).toBeNull();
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
  it('a política mais nova vem primeiro', () => {
    expect(
      sortPolicies([{ vigencia_desde: '2026-01-01' }, { vigencia_desde: '2026-06-01' }])
    ).toEqual([{ vigencia_desde: '2026-06-01' }, { vigencia_desde: '2026-01-01' }]);
  });
});
