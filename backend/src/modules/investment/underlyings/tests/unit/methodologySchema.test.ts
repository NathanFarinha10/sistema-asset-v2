import { describe, expect, it } from 'vitest';

import { creditConfigurationSchema } from '../../schemas/methodologySchemas';
import { DEFAULT_CONFIGURATION, type CreditConfiguration } from '../../utils/creditMethodology';

/** As invariantes que o motor assume (pacote gestao-de-ccis, "cci-caracterizacao"), mais as novas. */
const valid = () => structuredClone(DEFAULT_CONFIGURATION);
const accepts = (config: CreditConfiguration) =>
  creditConfigurationSchema.safeParse(config).success;

describe('a configuração de fábrica contra o schema', () => {
  it('a metodologia e a régua de fábrica passam nas invariantes', () => {
    expect(accepts(valid())).toBe(true);
  });

  it('a régua de HIGH REALTY sem PDD (a configuração em uso) também passa', () => {
    const config = valid();
    config.vehicleScales = { 'HIGH REALTY LTDA': { noProvision: true } };
    expect(accepts(config)).toBe(true);
  });

  it('pesos de pilares que não somam 100% são recusados', () => {
    const config = valid();
    config.methodology.pillars[0].weight = 0.5;
    expect(accepts(config)).toBe(false);
  });

  it('pesos de critérios que não somam 100% dentro do pilar são recusados', () => {
    const config = valid();
    config.methodology.pillars[0].criteria[0].weight = 0.1;
    expect(accepts(config)).toBe(false);
  });

  it('bandas fora de ordem decrescente são recusadas', () => {
    const config = valid();
    const bands = config.methodology.bands;
    [bands[0], bands[1]] = [bands[1], bands[0]];
    expect(accepts(config)).toBe(false);
  });

  it('banda sem spread (nem nulo) é recusada', () => {
    const config = valid();
    delete config.methodology.spreads['AAA'];
    expect(accepts(config)).toBe(false);
  });

  it('régua com buraco entre faixas é recusada', () => {
    const config = valid();
    config.pddScale[2].min = 20; // a anterior termina em 15 e esta passa a começar em 20
    expect(accepts(config)).toBe(false);
  });

  it('régua cuja última faixa tem teto é recusada: tem de cobrir qualquer atraso', () => {
    const config = valid();
    config.pddScale[config.pddScale.length - 1].max = 999;
    expect(accepts(config)).toBe(false);
  });

  it('percentual de provisão fora de 0 a 100 é recusado', () => {
    const config = valid();
    config.pddScale[0].pct = 120;
    expect(accepts(config)).toBe(false);
  });

  it('teto que aponta para um rating fora da escala é recusado', () => {
    const config = valid();
    config.methodology.ceilings[1].rating = 'ZZZ';
    expect(accepts(config)).toBe(false);
  });

  it('teto por limite sem o valor do limite é recusado', () => {
    const config = valid();
    delete config.methodology.ceilings[1].value;
    expect(accepts(config)).toBe(false);
  });

  it('curva com âncoras fora de ordem é recusada', () => {
    const config = valid();
    config.methodology.curves.ltv = [
      [50, 80],
      [10, 100],
    ];
    expect(accepts(config)).toBe(false);
  });

  it('cobertura mínima fora de 0 a 100% é recusada', () => {
    const config = valid();
    config.methodology.minimumCoverage = 1.5;
    expect(accepts(config)).toBe(false);
  });

  it('a régua de um veículo só pode trocar faixa que existe', () => {
    const config = valid();
    config.vehicleScales = { X: { pcts: { 'faixa-que-nao-existe': 10 } } };
    expect(accepts(config)).toBe(false);
  });
});
