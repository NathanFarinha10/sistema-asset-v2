import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { premissasSchema } from '../../schemas/productSchemas';
import { toAssumptions, toPremissas } from '../../utils/assumptionsMapping';
import { planLegacyImport } from '../../utils/legacyImport';
import { defaultAssumptions } from '../../utils/viabilityEngine';

const exportPath = join(
  __dirname,
  '../../../../../../../docs/migracao/pacotes/oportunidades/exportacao/simulacoes.json',
);
const exported = JSON.parse(readFileSync(exportPath, 'utf8')) as unknown;

describe('importação das simulações do sistema anterior', () => {
  it('só o FIDC High Brave entra, e o motor 1.0.0 confere com o resultado de lá', () => {
    const plan = planLegacyImport(exported);
    expect(plan.map((p) => p.name)).toEqual(['FIDC High Brave']);
    const [brave] = plan;
    expect(brave.matches).toBe(true);
    expect(brave.check.pl).toBeCloseTo(56_279_314.53, 2);
    expect(brave.author).toBe('Nathan Farinha');
    expect(brave.premissas.classes.map((c) => c.capital_inicial)).toEqual([
      18_000_000, 6_000_000, 6_000_000,
    ]);
  });

  it('as premissas convertidas passam no contrato da API', () => {
    const [brave] = planLegacyImport(exported);
    expect(premissasSchema.safeParse(brave.premissas).success).toBe(true);
  });
});

describe('contrato e motor', () => {
  it('ida e volta das premissas não perde nada', () => {
    const a = defaultAssumptions('FII', '2026-11-16');
    expect(toAssumptions(toPremissas(a))).toEqual(a);
  });
});
