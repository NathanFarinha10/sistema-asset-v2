import { describe, expect, it } from 'vitest';

import {
  describeAnalysis,
  foldAnalysis,
  needsApproval,
  qualitativeCriteria,
  validateAnalysis,
} from '../../utils/creditAnalysis';
import { DEFAULT_CONFIGURATION } from '../../utils/creditMethodology';

const config = DEFAULT_CONFIGURATION;
const [first] = qualitativeCriteria(config);

describe('decisões que pedem o segundo olho', () => {
  it('rating do comitê, elegibilidade, default e recuperação pedem; DSCR e nota qualitativa não', () => {
    expect(needsApproval('committee_rating')).toBe(true);
    expect(needsApproval('manual_eligibility')).toBe(true);
    expect(needsApproval('declared_default')).toBe(true);
    expect(needsApproval('in_recovery')).toBe(true);
    expect(needsApproval('dscr')).toBe(false);
    expect(needsApproval('qualitative')).toBe(false);
  });
});

describe('validação contra a metodologia', () => {
  it('DSCR é número entre 0 e 50', () => {
    expect(validateAnalysis('dscr', '', 1.35, config)).toEqual({ ok: true, value: 1.35 });
    expect(validateAnalysis('dscr', '', -1, config).ok).toBe(false);
    expect(validateAnalysis('dscr', '', '1,3', config).ok).toBe(false);
  });

  it('nota qualitativa: o critério precisa ser qualitativo e a nota uma âncora', () => {
    expect(first).toBeDefined();
    const anchor = first.criterion.levels?.[0]?.score ?? 50;
    const ok = validateAnalysis('qualitative', first.criterion.id, { score: anchor }, config);
    expect(ok).toEqual({ ok: true, value: { score: anchor } });
    expect(validateAnalysis('qualitative', 'ltv', { score: 50 }, config).ok).toBe(false);
    expect(validateAnalysis('qualitative', first.criterion.id, { score: 101 }, config).ok).toBe(
      false,
    );
    if (first.criterion.levels?.length) {
      expect(validateAnalysis('qualitative', first.criterion.id, { score: 1 }, config).ok).toBe(
        false,
      );
    }
  });

  it('a justificação vazia é descartada e a preenchida aparada', () => {
    const anchor = first.criterion.levels?.[0]?.score ?? 50;
    const result = validateAnalysis(
      'qualitative',
      first.criterion.id,
      { score: anchor, justification: '  SPE segregada  ' },
      config,
    );
    expect(result).toEqual({ ok: true, value: { score: anchor, justification: 'SPE segregada' } });
  });

  it('o rating do comitê é da escala da metodologia e volta na grafia dela', () => {
    const rating = config.methodology.bands[2].rating;
    expect(validateAnalysis('committee_rating', '', rating.toLowerCase(), config)).toEqual({
      ok: true,
      value: rating,
    });
    expect(validateAnalysis('committee_rating', '', 'ZZZ', config).ok).toBe(false);
  });

  it('as decisões de sim ou não só aceitam booleano', () => {
    expect(validateAnalysis('declared_default', '', true, config)).toEqual({
      ok: true,
      value: true,
    });
    expect(validateAnalysis('in_recovery', '', 'sim', config).ok).toBe(false);
    expect(validateAnalysis('manual_eligibility', '', false, config)).toEqual({
      ok: true,
      value: false,
    });
  });

  it('limpar (nulo) vale para qualquer tipo', () => {
    expect(validateAnalysis('dscr', '', null, config)).toEqual({ ok: true, value: null });
    expect(validateAnalysis('committee_rating', '', null, config)).toEqual({
      ok: true,
      value: null,
    });
  });
});

describe('as decisões vigentes que o motor lê', () => {
  it('sem decisão, tudo ausente: default e recuperação falsos, o resto nulo', () => {
    expect(foldAnalysis([])).toEqual({
      dscr: null,
      qualitative: {},
      declaredDefault: false,
      inRecovery: false,
      manualRating: null,
      manualEligible: null,
    });
  });

  it('dobra cada tipo e a limpa vale como ausente', () => {
    const folded = foldAnalysis([
      { kind: 'dscr', key: '', value: 1.4, cleared: false },
      {
        kind: 'qualitative',
        key: 'garantia_tipo',
        value: { score: 80, justification: 'ok' },
        cleared: false,
      },
      { kind: 'qualitative', key: 'colateral_qual', value: {}, cleared: true },
      { kind: 'committee_rating', key: '', value: 'BB', cleared: false },
      { kind: 'manual_eligibility', key: '', value: false, cleared: false },
      { kind: 'declared_default', key: '', value: true, cleared: false },
      { kind: 'in_recovery', key: '', value: {}, cleared: true },
    ]);
    expect(folded).toEqual({
      dscr: 1.4,
      qualitative: { garantia_tipo: { score: 80, justification: 'ok' } },
      declaredDefault: true,
      inRecovery: false,
      manualRating: 'BB',
      manualEligible: false,
    });
  });
});

describe('texto da decisão', () => {
  it('descreve cada tipo em português', () => {
    expect(describeAnalysis('dscr', '', 1.35)).toBe('DSCR: 1,35');
    expect(describeAnalysis('committee_rating', '', 'BB')).toBe('Rating do comitê: BB');
    expect(describeAnalysis('declared_default', '', true)).toBe('Default declarado: sim');
    expect(describeAnalysis('in_recovery', '', null)).toBe('Em recuperação: limpar');
    expect(describeAnalysis('qualitative', 'x', { score: 80 }, 'Robustez')).toBe(
      'Nota qualitativa de Robustez: 80',
    );
  });
});
