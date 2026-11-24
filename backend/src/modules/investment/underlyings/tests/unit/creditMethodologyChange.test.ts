import { describe, expect, it } from 'vitest';

import { creditConfigurationSchema } from '../../schemas/methodologySchemas';
import { DEFAULT_CONFIGURATION } from '../../utils/creditMethodology';
import {
  applyMethodologyPatch,
  describeMethodologyChanges,
} from '../../utils/creditMethodologyChange';

const current = DEFAULT_CONFIGURATION;

describe('proposta de metodologia', () => {
  it('aplica os parâmetros a uma cópia e não toca a versão vigente', () => {
    const result = applyMethodologyPatch(current, { minimumCoverage: 0.7, maxLtv: 75 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.configuration.methodology.minimumCoverage).toBe(0.7);
    expect(result.configuration.methodology.eligibility.maxLtv).toBe(75);
    expect(current.methodology.minimumCoverage).not.toBe(0.7);
  });

  it('o percentual de uma faixa muda pelo id; faixa que não existe é recusada', () => {
    const band = current.pddScale[1];
    const ok = applyMethodologyPatch(current, { pddPcts: { [band.id]: band.pct + 1 } });
    expect(ok.ok && ok.configuration.pddScale[1].pct).toBe(band.pct + 1);
    expect(applyMethodologyPatch(current, { pddPcts: { inexistente: 5 } }).ok).toBe(false);
  });

  it('descreve em frases o que mudou, e só o que mudou', () => {
    const next = applyMethodologyPatch(current, {
      minimumCoverage: 0.7,
      maxDaysPastDue: 120,
      contagionByVehicle: !current.contagionByVehicle,
      pddPcts: { [current.pddScale[2].id]: 50 },
    });
    if (!next.ok) throw new Error(next.message);
    const changes = describeMethodologyChanges(current, next.configuration);
    expect(changes).toHaveLength(4);
    expect(changes[0]).toContain('Cobertura mínima');
    expect(changes[0]).toContain('80%');
    expect(changes[0]).toContain('70%');
    expect(describeMethodologyChanges(current, current)).toEqual([]);
  });

  it('a configuração proposta passa nas invariantes do motor', () => {
    const next = applyMethodologyPatch(current, { minimumCoverage: 0.6 });
    if (!next.ok) throw new Error(next.message);
    expect(creditConfigurationSchema.safeParse(next.configuration).success).toBe(true);
  });
});
