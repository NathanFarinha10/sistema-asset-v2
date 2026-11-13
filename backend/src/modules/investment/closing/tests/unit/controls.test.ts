import { describe, expect, it } from 'vitest';

import {
  controlsSummary,
  controlState,
  sortFundControls,
  type FundControls,
} from '../../utils/controls';

const run = (baseDate: string, trigger = 'carteira_publicada') => ({
  baseDate,
  runAt: `${baseDate}T20:00:00.000Z`,
  trigger,
});

describe('controles no fechamento do dia', () => {
  it('em dia quando a execução leu a carteira mais recente do fundo (ou uma posterior)', () => {
    expect(controlState('risco', '2026-09-24', run('2026-09-24')).status).toBe('em_dia');
    expect(controlState('risco', '2026-09-24', run('2026-09-25')).status).toBe('em_dia');
  });

  it('defasado quando a carteira lida é mais antiga que a última do fundo', () => {
    const s = controlState('liquidez', '2026-09-24', run('2026-09-23', 'manual'));
    expect(s).toMatchObject({ status: 'defasado', baseDate: '2026-09-23', trigger: 'manual' });
  });

  it('sem execução, nunca avaliado', () => {
    expect(controlState('enquadramento', '2026-09-24', null)).toMatchObject({
      status: 'nunca',
      baseDate: null,
    });
  });

  const fund = (name: string, statuses: ('em_dia' | 'defasado' | 'nunca')[]): FundControls => ({
    fundId: name,
    fundName: name,
    latestPortfolio: '2026-09-24',
    states: statuses.map((status, i) => ({
      control: (['enquadramento', 'liquidez', 'risco'] as const)[i],
      status,
      baseDate: null,
      runAt: null,
      trigger: null,
    })),
    openBreaches: 2,
    blockingBreaches: 0,
    underPressure: name === 'B',
  });

  it('os fundos com controle fora do dia vêm primeiro', () => {
    const sorted = sortFundControls([
      fund('A', ['em_dia', 'em_dia', 'em_dia']),
      fund('B', ['defasado', 'nunca', 'em_dia']),
      fund('C', ['em_dia', 'defasado', 'em_dia']),
    ]);
    expect(sorted.map((f) => f.fundName)).toEqual(['B', 'C', 'A']);
  });

  it('o resumo conta fundos em dia, controles defasados e nunca avaliados', () => {
    expect(
      controlsSummary([
        fund('A', ['em_dia', 'em_dia', 'em_dia']),
        fund('B', ['defasado', 'nunca', 'em_dia']),
      ]),
    ).toEqual({ funds: 2, upToDate: 1, behind: 1, never: 1, openBreaches: 4, underPressure: 1 });
  });
});
