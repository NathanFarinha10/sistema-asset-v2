import type { Quote } from './indices';

/**
 * Os leitores das fontes (puros): o JSON do SGS, o OData do Focus e o CSV da ETTJ da ANBIMA.
 * Leiaute desconhecido é erro, não tentativa (regra de dado 4): a coleta registra e segue.
 */

const brDate = (text: string): string => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!m) throw new Error(`Data fora do formato dd/mm/aaaa: ${text}`);
  return `${m[3]}-${m[2]}-${m[1]}`;
};

/** Número no formato brasileiro do CSV da ANBIMA ("1.008", "7,8109", "1,4E-03"). */
const brNumber = (text: string): number | null => {
  const t = text.trim();
  if (!t) return null;
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error(`Número inválido: ${text}`);
  return n;
};

/** O JSON do SGS: `[{ "data": "dd/mm/aaaa", "valor": "0.050788" }]`. */
export function parseSgs(body: unknown): Quote[] {
  if (!Array.isArray(body)) throw new Error('O SGS não devolveu uma lista.');
  return body.map((row: unknown) => {
    const r = row as { data?: unknown; valor?: unknown };
    if (typeof r.data !== 'string' || typeof r.valor !== 'string') {
      throw new Error('Linha do SGS sem data ou valor.');
    }
    const value = Number(r.valor);
    if (!Number.isFinite(value)) throw new Error(`Valor inválido no SGS: ${r.valor}`);
    return { date: brDate(r.data), value };
  });
}

export interface FocusRow {
  indicator: string;
  referenceYear: number;
  surveyDate: string;
  median: number;
  mean: number | null;
  stdDev: number | null;
  minimum: number | null;
  maximum: number | null;
  respondents: number | null;
}

const optional = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** O OData de `ExpectativasMercadoAnuais` (só `baseCalculo eq 0`, a mediana de 30 dias). */
export function parseFocus(body: unknown): FocusRow[] {
  const value = (body as { value?: unknown })?.value;
  if (!Array.isArray(value)) throw new Error('O Focus não devolveu `value`.');
  return value.map((row: unknown) => {
    const r = row as Record<string, unknown>;
    if (
      typeof r.Indicador !== 'string' ||
      typeof r.Data !== 'string' ||
      typeof r.Mediana !== 'number'
    ) {
      throw new Error('Linha do Focus sem indicador, data ou mediana.');
    }
    const year = Number(r.DataReferencia);
    if (!Number.isInteger(year))
      throw new Error(`Ano de referência inválido: ${String(r.DataReferencia)}`);
    return {
      indicator: r.Indicador,
      referenceYear: year,
      surveyDate: r.Data.slice(0, 10),
      median: r.Mediana,
      mean: optional(r.Media),
      stdDev: optional(r.DesvioPadrao),
      minimum: optional(r.Minimo),
      maximum: optional(r.Maximo),
      respondents: optional(r.numeroRespondentes),
    };
  });
}

export interface EttjCurve {
  date: string;
  parameters: Record<'PREFIXADOS' | 'IPCA', number[]>;
  points: {
    businessDays: number;
    real: number | null;
    prefixed: number | null;
    implied: number | null;
  }[];
}

/**
 * O CSV da ETTJ da ANBIMA (`CZ-down.asp`): a data e os parâmetros Svensson na primeira linha e
 * seguintes, depois o bloco "ETTJ Inflação Implicita (IPCA)" com os vértices em dias úteis. O
 * bloco é achado pelo cabeçalho das colunas, não pela posição.
 */
export function parseEttj(csv: string): EttjCurve {
  const lines = csv.replace(/\r/g, '').split('\n');
  const header = lines[0]?.split(';') ?? [];
  if (header[1]?.trim() !== 'Beta 1')
    throw new Error('ETTJ: cabeçalho dos parâmetros desconhecido.');
  const date = brDate(header[0]);

  const parameters = {} as EttjCurve['parameters'];
  for (const name of ['PREFIXADOS', 'IPCA'] as const) {
    const line = lines.find((l) => l.startsWith(`${name};`));
    if (!line) throw new Error(`ETTJ: faltam os parâmetros de ${name}.`);
    parameters[name] = line
      .split(';')
      .slice(1, 7)
      .map((v) => {
        const n = brNumber(v);
        if (n === null) throw new Error(`ETTJ: parâmetro vazio em ${name}.`);
        return n;
      });
  }

  const start = lines.findIndex((l) => l.startsWith('Vertices;') && l.includes('ETTJ IPCA'));
  if (start < 0) throw new Error('ETTJ: bloco de vértices desconhecido.');
  const columns = lines[start].split(';').map((c) => c.trim());
  const col = (name: string) => {
    const i = columns.indexOf(name);
    if (i < 0) throw new Error(`ETTJ: falta a coluna ${name}.`);
    return i;
  };
  const iReal = col('ETTJ IPCA');
  const iPre = col('ETTJ PREF');
  const iImplied = columns.findIndex((c) => c.startsWith('Infla'));
  const points: EttjCurve['points'] = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.trim()) break;
    const cells = line.split(';');
    const businessDays = brNumber(cells[0]);
    if (businessDays === null) break;
    points.push({
      businessDays,
      real: brNumber(cells[iReal] ?? ''),
      prefixed: brNumber(cells[iPre] ?? ''),
      implied: iImplied >= 0 ? brNumber(cells[iImplied] ?? '') : null,
    });
  }
  if (points.length === 0) throw new Error('ETTJ: nenhum vértice.');
  return { date, parameters, points };
}

/**
 * O que entra de uma coleta: os pontos novos; o ponto que já existe com o mesmo valor é
 * ignorado; o que existe com outro valor é revisão da fonte, que não sobrescreve e vira aviso.
 */
export function newQuotes(existing: Map<string, number>, incoming: Quote[]) {
  const toInsert: Quote[] = [];
  const revisions: { date: string; stored: number; source: number }[] = [];
  let unchanged = 0;
  for (const q of incoming) {
    const stored = existing.get(q.date);
    if (stored === undefined) toInsert.push(q);
    else if (Math.abs(stored - q.value) > 1e-9)
      revisions.push({ date: q.date, stored, source: q.value });
    else unchanged += 1;
  }
  return { toInsert, revisions, unchanged };
}
