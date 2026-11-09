/**
 * A tabela do Focus numa data (puro): para cada indicador, a pesquisa mais recente até a data e
 * a mediana de uma semana antes, por ano de referência (o ano da data e os três seguintes).
 */

export interface FocusPoint {
  indicator: string;
  referenceYear: number;
  surveyDate: string;
  median: number;
}

export interface FocusLine {
  indicator: string;
  surveyDate: string;
  previousSurveyDate: string | null;
  years: { year: number; median: number; previous: number | null }[];
}

const minusDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

export function focusTable(
  rows: FocusPoint[],
  date: string,
  indicators: readonly string[],
): FocusLine[] {
  const firstYear = Number(date.slice(0, 4));
  const lines: FocusLine[] = [];
  for (const indicator of indicators) {
    const mine = rows.filter((r) => r.indicator === indicator && r.surveyDate <= date);
    const latest = mine
      .map((r) => r.surveyDate)
      .sort()
      .at(-1);
    if (!latest) continue;
    const weekBefore = minusDays(latest, 7);
    const previous =
      mine
        .map((r) => r.surveyDate)
        .filter((d) => d <= weekBefore)
        .sort()
        .at(-1) ?? null;
    const years = [0, 1, 2, 3].flatMap((offset) => {
      const year = firstYear + offset;
      const now = mine.find((r) => r.surveyDate === latest && r.referenceYear === year);
      if (!now) return [];
      const before = previous
        ? mine.find((r) => r.surveyDate === previous && r.referenceYear === year)
        : undefined;
      return [{ year, median: now.median, previous: before?.median ?? null }];
    });
    lines.push({ indicator, surveyDate: latest, previousSurveyDate: previous, years });
  }
  return lines;
}
