import { describe, expect, it } from 'vitest';

import { focusTable, type FocusPoint } from '../../utils/focus';

const p = (surveyDate: string, referenceYear: number, median: number): FocusPoint => ({
  indicator: 'IPCA',
  referenceYear,
  surveyDate,
  median,
});

describe('tabela do Focus', () => {
  const rows = [
    p('2026-10-30', 2026, 5.3),
    p('2026-10-30', 2027, 4.3),
    p('2026-11-06', 2026, 5.2195),
    p('2026-11-06', 2027, 4.25),
    p('2026-11-06', 2031, 3.5),
  ];

  it('a pesquisa mais recente até a data, com a de uma semana antes', () => {
    const [ipca] = focusTable(rows, '2026-11-09', ['IPCA']);
    expect(ipca.surveyDate).toBe('2026-11-06');
    expect(ipca.previousSurveyDate).toBe('2026-10-30');
    expect(ipca.years).toEqual([
      { year: 2026, median: 5.2195, previous: 5.3 },
      { year: 2027, median: 4.25, previous: 4.3 },
    ]);
  });

  it('numa data anterior, a pesquisa daquela época', () => {
    const [ipca] = focusTable(rows, '2026-11-02', ['IPCA']);
    expect(ipca.surveyDate).toBe('2026-10-30');
    expect(ipca.previousSurveyDate).toBeNull();
  });

  it('indicador sem pesquisa fica fora', () => {
    expect(focusTable(rows, '2026-11-09', ['Selic'])).toEqual([]);
  });
});
