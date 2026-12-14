import { describe, expect, it } from 'vitest';

import { registryLiquidity, resolveProfile } from '@shared/domain/liquidity/profiles';

const AS_OF = '2026-09-24'; // quinta-feira

describe('o que o cadastro diz da liquidez', () => {
  it('o giro e o prazo da ficha do instrumento valem', () => {
    expect(
      registryLiquidity({
        fields: {
          giro_diario_medio: 111_000,
          liquidacao_resgate_dias: 32,
          contagem_prazos: 'corridos',
        },
        fund: null,
      }),
    ).toEqual({ dailyVolume: 111_000, settlementDays: 32, dayCount: 'corridos' });
  });

  it('sem prazo na ficha, vale o do fundo investido que está no cadastro', () => {
    expect(
      registryLiquidity({
        fields: {},
        fund: { condominium: 'aberto', redemptionSettlementDays: 31, termsDayCount: 'uteis' },
      }),
    ).toEqual({ dailyVolume: null, settlementDays: 31, dayCount: 'uteis' });
  });

  it('o prazo da ficha vence o do fundo, e fundo fechado não tem prazo de resgate', () => {
    const open = { condominium: 'aberto', redemptionSettlementDays: 31, termsDayCount: 'uteis' };
    expect(
      registryLiquidity({ fields: { liquidacao_resgate_dias: 5 }, fund: open }).settlementDays,
    ).toBe(5);
    expect(
      registryLiquidity({
        fields: {},
        fund: { ...open, condominium: 'fechado' },
      }),
    ).toEqual({ dailyVolume: null, settlementDays: null, dayCount: null });
  });

  it('giro zero, negativo ou fora de número não conta', () => {
    expect(
      registryLiquidity({ fields: { giro_diario_medio: 0 }, fund: null }).dailyVolume,
    ).toBeNull();
    expect(
      registryLiquidity({ fields: { giro_diario_medio: '100' }, fund: null }).dailyVolume,
    ).toBeNull();
  });
});

describe('o perfil que vale', () => {
  it('sem ajuste e sem cadastro, não há perfil', () => {
    expect(resolveProfile({ manual: null, registry: null, asOf: AS_OF })).toBeNull();
    expect(
      resolveProfile({
        manual: null,
        registry: { dailyVolume: null, settlementDays: null, dayCount: null },
        asOf: AS_OF,
      }),
    ).toBeNull();
  });

  it('o prazo do cadastro em dias corridos conta a partir da data', () => {
    expect(
      resolveProfile({
        manual: null,
        registry: { dailyVolume: null, settlementDays: 32, dayCount: 'corridos' },
        asOf: AS_OF,
      }),
    ).toEqual({
      dailyVolume: null,
      redemptionDays: 32,
      dailyVolumeOrigin: null,
      redemptionOrigin: 'cadastro',
    });
  });

  it('o prazo em dias úteis vira dias corridos pelo calendário', () => {
    const resolved = resolveProfile({
      manual: null,
      registry: { dailyVolume: null, settlementDays: 5, dayCount: 'uteis' },
      asOf: AS_OF,
    });
    // quinta + 5 dias úteis = quinta seguinte (7 dias corridos)
    expect(resolved?.redemptionDays).toBe(7);
  });

  it('o ajuste manual vence o cadastro campo a campo', () => {
    const resolved = resolveProfile({
      manual: { dailyVolume: 50_000, redemptionDays: null },
      registry: { dailyVolume: 111_000, settlementDays: 10, dayCount: 'corridos' },
      asOf: AS_OF,
    });
    expect(resolved).toEqual({
      dailyVolume: 50_000,
      redemptionDays: 10,
      dailyVolumeOrigin: 'manual',
      redemptionOrigin: 'cadastro',
    });
  });

  it('o campo vazio do ajuste nunca apaga o que o cadastro traz', () => {
    const resolved = resolveProfile({
      manual: { dailyVolume: null, redemptionDays: 3 },
      registry: { dailyVolume: 111_000, settlementDays: null, dayCount: null },
      asOf: AS_OF,
    });
    expect(resolved).toMatchObject({ dailyVolume: 111_000, redemptionDays: 3 });
  });
});
