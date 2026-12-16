/**
 * A visão dos imóveis do Real Estate Assets (pacote real-estate-assets, etapa 2), montada só com o
 * que a carteira conta: onde cada imóvel está, quanto vale, desde quando e se ainda está na
 * última carteira da subclasse. Função pura.
 *
 * O valor e a situação vêm da carteira, nunca de um campo digitado (o `status` e os valores do
 * sistema anterior não migram: pacote, armadilhas 2 a 5). "Fora da carteira" não quer dizer
 * "vendido": é só o que a carteira mostra; a venda será um evento registrado e aprovado.
 */

export const REAL_ESTATE_VIEW_VERSION = '1.0.0';

export interface PropertyInput {
  instrumentId: string;
  name: string;
  development: string | null;
  tower: string | null;
  unit: string | null;
  registration: string | null;
  registry: string | null;
}

/** Uma aparição do imóvel numa carteira de uma subclasse. */
export interface PropertyEntry {
  instrumentId: string;
  fundId: string;
  classId: string;
  date: string;
  value: number;
  /** `propria` entra nos totais; a participação intra-fundo fica de fora. */
  exposure: string;
}

export type PropertySituation = 'na_carteira' | 'fora_da_carteira' | 'nunca_em_carteira';

export interface PropertyRow extends PropertyInput {
  situation: PropertySituation;
  fundId: string | null;
  classId: string | null;
  firstDate: string | null;
  firstValue: number | null;
  /** A última vez que a carteira trouxe o imóvel: se não é a carteira de hoje, ele saiu dela. */
  lastDate: string | null;
  lastValue: number | null;
  valueChange: number | null;
  /** Fração (0,1 = 10%). */
  valueChangePct: number | null;
}

export interface DevelopmentRow {
  development: string;
  properties: number;
  inPortfolio: number;
  /** Soma dos valores dos imóveis que estão na última carteira. */
  value: number;
}

export interface RealEstateView {
  rows: PropertyRow[];
  summary: {
    properties: number;
    inPortfolio: number;
    outOfPortfolio: number;
    neverInPortfolio: number;
    withoutRegistration: number;
    value: number;
  };
  developments: DevelopmentRow[];
  methodVersion: string;
}

const NO_DEVELOPMENT = 'Sem empreendimento';

/**
 * Monta a visão. `classLatest` é a data da última carteira de cada subclasse: o imóvel está "na
 * carteira" quando a última aparição dele é a dessa data.
 */
export function buildRealEstateView(
  properties: PropertyInput[],
  entries: PropertyEntry[],
  classLatest: ReadonlyMap<string, string>,
): RealEstateView {
  const byProperty = new Map<string, PropertyEntry[]>();
  for (const entry of entries) {
    if (entry.exposure !== 'propria') continue;
    byProperty.set(entry.instrumentId, [...(byProperty.get(entry.instrumentId) ?? []), entry]);
  }

  const rows: PropertyRow[] = properties.map((property) => {
    const own = [...(byProperty.get(property.instrumentId) ?? [])].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    if (own.length === 0) {
      return {
        ...property,
        situation: 'nunca_em_carteira',
        fundId: null,
        classId: null,
        firstDate: null,
        firstValue: null,
        lastDate: null,
        lastValue: null,
        valueChange: null,
        valueChangePct: null,
      };
    }
    const first = own[0];
    const lastDate = own[own.length - 1].date;
    // No último dia o imóvel pode estar em mais de uma subclasse do mesmo fundo: soma.
    const last = own.filter((e) => e.date === lastDate);
    const lastValue = last.reduce((sum, e) => sum + e.value, 0);
    const latest = classLatest.get(last[0].classId) ?? null;
    const change = lastValue - first.value;
    return {
      ...property,
      situation: latest !== null && lastDate >= latest ? 'na_carteira' : 'fora_da_carteira',
      fundId: last[0].fundId,
      classId: last[0].classId,
      firstDate: first.date,
      firstValue: first.value,
      lastDate,
      lastValue,
      valueChange: change,
      valueChangePct: first.value !== 0 ? change / first.value : null,
    };
  });

  rows.sort(
    (a, b) =>
      (a.development ?? '~').localeCompare(b.development ?? '~') ||
      a.name.localeCompare(b.name, 'pt-BR', { numeric: true }),
  );

  const developments = new Map<string, DevelopmentRow>();
  for (const row of rows) {
    const key = row.development ?? NO_DEVELOPMENT;
    const found = developments.get(key) ?? {
      development: key,
      properties: 0,
      inPortfolio: 0,
      value: 0,
    };
    found.properties += 1;
    if (row.situation === 'na_carteira') {
      found.inPortfolio += 1;
      found.value += row.lastValue ?? 0;
    }
    developments.set(key, found);
  }

  const inPortfolio = rows.filter((r) => r.situation === 'na_carteira');
  return {
    rows,
    summary: {
      properties: rows.length,
      inPortfolio: inPortfolio.length,
      outOfPortfolio: rows.filter((r) => r.situation === 'fora_da_carteira').length,
      neverInPortfolio: rows.filter((r) => r.situation === 'nunca_em_carteira').length,
      withoutRegistration: rows.filter((r) => r.registration === null).length,
      value: inPortfolio.reduce((sum, r) => sum + (r.lastValue ?? 0), 0),
    },
    developments: [...developments.values()].sort((a, b) => b.value - a.value),
    methodVersion: REAL_ESTATE_VIEW_VERSION,
  };
}
