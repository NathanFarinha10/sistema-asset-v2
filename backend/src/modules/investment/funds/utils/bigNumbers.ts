/**
 * Big Numbers da gestora (pacote dashboard-geral): AUM, quebras, receita de gestão estimada,
 * captação líquida e a gestora de cada fundo. Funções puras, portadas de `carteiras-helpers` do
 * sistema anterior com os testes; `quotaEvents` foi reescrita a partir da regra e dos testes do
 * pacote carteiras-reconstrucao, porque o código dela não veio.
 */

export const BIG_NUMBERS_VERSION = '1.0.0';

export const MANAGER_NOT_INFORMED = 'nao_informada';
export const MANAGER_NOT_INFORMED_LABEL = 'Gestora não informada';

/** O `tipofundo` do header ANBIMA com rótulo conhecido (pacote ingestao-xml-anbima). */
export const FUND_TYPE_LABELS: Record<string, string> = {
  '331': 'Multimercado',
  '348': 'FIDC',
  '374': 'FII / FIAGRO',
  '1353': 'FII',
};

export function fundTypeLabel(code: string | null): string {
  if (!code) return 'Sem tipo informado';
  return FUND_TYPE_LABELS[code] ? `${FUND_TYPE_LABELS[code]} (${code})` : `Tipo ${code}`;
}

/* ------------------------------------ AUM ------------------------------------ */

export interface ClassPositionPoint {
  fundId: string;
  classId: string;
  date: string;
  netAssets: number;
}

/**
 * A carteira vigente de cada classe numa data: a mais recente em ou antes dela (regra 1). É por
 * classe, não por fundo: pegar a mais recente por fundo sumia com a classe irmã.
 */
export function latestByClass<T extends ClassPositionPoint>(points: T[], date: string): T[] {
  const latest = new Map<string, T>();
  for (const p of points) {
    if (p.date > date) continue;
    const current = latest.get(p.classId);
    if (!current || p.date > current.date) latest.set(p.classId, p);
  }
  return [...latest.values()];
}

/**
 * AUM bruto numa data: a soma do PL da carteira vigente de cada classe (decisão do usuário de
 * 09/11/2026: na capa vai só o bruto, sem descontar fundo da casa). Antes da primeira carteira
 * da base não há AUM: "variação" seria só a entrada de dados.
 */
export function grossAumAt(points: ClassPositionPoint[], date: string, firstDate: string) {
  if (date < firstDate) return null;
  const vigentes = latestByClass(points, date);
  return vigentes.length ? vigentes.reduce((s, p) => s + p.netAssets, 0) : null;
}

/** A variação do AUM contra uma data de comparação; nula quando não há AUM naquela data. */
export function aumChange(current: number, previous: number | null) {
  if (previous === null) return { previous: null, change: null, pct: null };
  return {
    previous,
    change: current - previous,
    pct: previous ? (current / previous - 1) * 100 : null,
  };
}

export interface Bucket {
  key: string;
  label: string;
  value: number;
  count: number;
  pct: number;
}

/** Agrega em grupos ordenados por valor, com o % sobre o total. */
export function bucketize(items: { key: string; label: string; value: number }[]): Bucket[] {
  const groups = new Map<string, { label: string; value: number; count: number }>();
  for (const item of items) {
    const current = groups.get(item.key) ?? { label: item.label, value: 0, count: 0 };
    current.value += item.value;
    current.count += 1;
    groups.set(item.key, current);
  }
  const total = [...groups.values()].reduce((s, g) => s + g.value, 0) || 1;
  return [...groups.entries()]
    .map(([key, g]) => ({ key, ...g, pct: (g.value / total) * 100 }))
    .sort((a, b) => b.value - a.value);
}

/* --------------------------------- receita de gestão --------------------------------- */

export interface ManagementRevenue {
  annual: number;
  aumWithFee: number;
  aumWithoutFee: number;
  averageFeePct: number | null;
  /** Quanto do PL considerado tem taxa, em %. */
  coveragePct: number | null;
}

/**
 * Receita de gestão estimada: Σ PL × taxa de gestão anual, por classe. PL sem taxa não vira
 * receita zero: fica em `aumWithoutFee`, para a tela dizer quanto do AUM a estimativa não
 * cobre. É anualizada sobre o PL de hoje, sem performance e sem dividir entre gestoras.
 */
export function managementRevenue(
  classes: { netAssets: number; feePct: number | null }[],
): ManagementRevenue {
  let annual = 0;
  let aumWithFee = 0;
  let aumWithoutFee = 0;
  for (const c of classes) {
    if (c.netAssets <= 0) continue;
    if (c.feePct == null) {
      aumWithoutFee += c.netAssets;
      continue;
    }
    annual += c.netAssets * (c.feePct / 100);
    aumWithFee += c.netAssets;
  }
  return {
    annual,
    aumWithFee,
    aumWithoutFee,
    averageFeePct: aumWithFee > 0 ? (annual / aumWithFee) * 100 : null,
    coveragePct:
      aumWithFee + aumWithoutFee > 0 ? (aumWithFee / (aumWithFee + aumWithoutFee)) * 100 : null,
  };
}

/* ------------------------------------ gestoras ------------------------------------ */

export interface FundManager {
  key: string;
  label: string;
  cnpj: string | null;
  /** Entrou pelo nome (sem CNPJ), casando com uma gestora só. */
  byName: boolean;
}

const normalizedName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Um nome é prefixo do outro, palavra a palavra ("high asset" e "high asset management"). */
const sameBaseName = (a: string, b: string) =>
  `${a} `.startsWith(`${b} `) || `${b} `.startsWith(`${a} `);

const notInformed = (): FundManager => ({
  key: MANAGER_NOT_INFORMED,
  label: MANAGER_NOT_INFORMED_LABEL,
  cnpj: null,
  byName: false,
});

/**
 * A gestora de cada fundo (regra 9). Quem identifica é o CNPJ; o rótulo é o nome mais longo
 * visto. O cadastro do fundo vale primeiro; depois a carteira mais recente que traz o CNPJ. Sem
 * CNPJ, o nome só decide se casar com uma gestora, e fica marcado; senão, "não informada". O
 * fundo inteiro vai para a gestora de hoje, histórico incluído (regra 10).
 */
export function fundManagers(
  positions: {
    fundId: string;
    date: string;
    managerCnpj: string | null;
    managerName: string | null;
  }[],
  registry: Map<string, { managerCnpj: string | null; managerName: string | null }> = new Map(),
): Map<string, FundManager> {
  const ordered = [...positions].sort((a, b) => b.date.localeCompare(a.date));
  const namesByCnpj = new Map<string, Set<string>>();
  const note = (cnpj: string, name: string | null) => {
    const set = namesByCnpj.get(cnpj) ?? new Set<string>();
    if (name?.trim()) set.add(name.trim());
    namesByCnpj.set(cnpj, set);
  };
  for (const p of ordered) if (p.managerCnpj) note(p.managerCnpj, p.managerName);
  for (const r of registry.values()) if (r.managerCnpj) note(r.managerCnpj, r.managerName);
  const label = (cnpj: string) =>
    [...(namesByCnpj.get(cnpj) ?? [])].sort((a, b) => b.length - a.length)[0] ?? `Gestora ${cnpj}`;
  const byCnpj = (cnpj: string, byName: boolean): FundManager => ({
    key: cnpj,
    label: label(cnpj),
    cnpj,
    byName,
  });

  const byFund = new Map<string, FundManager>();
  const withoutCnpj = new Map<string, string | null>();
  for (const [fund, r] of registry) {
    if (r.managerCnpj) byFund.set(fund, byCnpj(r.managerCnpj, false));
    else if (r.managerName?.trim()) withoutCnpj.set(fund, r.managerName.trim());
  }
  for (const p of ordered) {
    if (byFund.has(p.fundId)) continue;
    if (p.managerCnpj) {
      byFund.set(p.fundId, byCnpj(p.managerCnpj, false));
      withoutCnpj.delete(p.fundId);
    } else if (
      !withoutCnpj.has(p.fundId) ||
      (!withoutCnpj.get(p.fundId) && p.managerName?.trim())
    ) {
      withoutCnpj.set(p.fundId, p.managerName?.trim() || null);
    }
  }
  for (const [fund, name] of withoutCnpj) {
    if (byFund.has(fund)) continue;
    const target = name ? normalizedName(name) : '';
    const candidates = target
      ? [...namesByCnpj.entries()]
          .filter(([, names]) => [...names].some((n) => sameBaseName(target, normalizedName(n))))
          .map(([cnpj]) => cnpj)
      : [];
    byFund.set(fund, candidates.length === 1 ? byCnpj(candidates[0], true) : notInformed());
  }
  return byFund;
}

export interface ManagerOption {
  key: string;
  label: string;
  cnpj: string | null;
  fundCount: number;
  aum: number;
  /** Fundos que entraram pelo nome. */
  byName: string[];
}

/** As gestoras com os fundos e o AUM na data; maior primeiro, "não informada" por último. */
export function managerOptions(
  vigentes: { fundId: string; fundName: string; netAssets: number }[],
  managers: Map<string, FundManager>,
): ManagerOption[] {
  const options = new Map<string, ManagerOption>();
  const counted = new Set<string>();
  for (const v of vigentes) {
    const m = managers.get(v.fundId) ?? notInformed();
    const option = options.get(m.key) ?? {
      key: m.key,
      label: m.label,
      cnpj: m.cnpj,
      fundCount: 0,
      aum: 0,
      byName: [],
    };
    option.aum += v.netAssets;
    if (!counted.has(v.fundId)) {
      counted.add(v.fundId);
      option.fundCount += 1;
      if (m.byName) option.byName.push(v.fundName);
    }
    options.set(m.key, option);
  }
  return [...options.values()].sort((a, b) =>
    a.key === MANAGER_NOT_INFORMED ? 1 : b.key === MANAGER_NOT_INFORMED ? -1 : b.aum - a.aum,
  );
}

/* ------------------------------------ captação ------------------------------------ */

export interface QuotaPoint {
  date: string;
  quotaValue: number | null;
  quotaCount: number | null;
}

/** Quanto a quantidade e a cota precisam andar para ser evento, e quanto o PL pode mexer. */
const EVENT_MIN_FACTOR = 1.5;
const EVENT_PL_TOLERANCE = 0.02;

/**
 * Grupamento e desdobramento: a quantidade muda por um fator e a cota muda pelo inverso, com o
 * PL parado. Emissão (quantidade sobe, cota parada), reavaliação (cota sobe, quantidade parada)
 * e saltos que não se compensam não são evento. Sem quantidade não há como reconhecer.
 */
export function quotaEvents(points: QuotaPoint[]): { date: string; factor: number }[] {
  const ordered = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const events: { date: string; factor: number }[] = [];
  for (let i = 1; i < ordered.length; i++) {
    const before = ordered[i - 1];
    const after = ordered[i];
    if (!before.quotaCount || !after.quotaCount || !before.quotaValue || !after.quotaValue) {
      continue;
    }
    const factor = before.quotaCount / after.quotaCount;
    const quotaFactor = after.quotaValue / before.quotaValue;
    const big = factor >= EVENT_MIN_FACTOR || factor <= 1 / EVENT_MIN_FACTOR;
    const compensates = Math.abs(quotaFactor / factor - 1) <= EVENT_PL_TOLERANCE;
    if (big && compensates) events.push({ date: after.date, factor });
  }
  return events;
}

export interface FlowPoint {
  fundId: string;
  classId: string;
  date: string;
  source: string;
  quotaValue: number | null;
  quotaCount: number | null;
}

export interface MonthlyFlow {
  month: string;
  inflows: number;
  outflows: number;
  net: number;
}

const nextMonth = (m: string): string => {
  const [year, month] = m.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
};

/**
 * Captação líquida por mês (regras 6 a 8): a variação da quantidade de cotas de cada classe
 * entre duas carteiras seguidas, valorizada pela cota do dia. É uma estimativa: sem o passivo,
 * a plataforma deduz o fluxo das carteiras.
 * - Fora: grupamento e desdobramento, troca de fonte (memória ↔ XML), a primeira carteira do
 *   fundo e variação abaixo de um milionésimo.
 * - Migração entre classes não é captação: o fluxo é compensado por fundo e dia; a classe que
 *   nasce num fundo existente entra como emissão.
 * - Resgate total usa a cota da véspera.
 */
export function monthlyNetFlows(points: FlowPoint[], from: string, to: string): MonthlyFlow[] {
  const months = new Map<string, MonthlyFlow>();
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextMonth(m)) {
    months.set(m, { month: m, inflows: 0, outflows: 0, net: 0 });
  }
  const byClass = new Map<string, FlowPoint[]>();
  const fundStart = new Map<string, string>();
  for (const p of points) {
    if (p.quotaCount == null) continue;
    const series = byClass.get(p.classId) ?? [];
    series.push(p);
    byClass.set(p.classId, series);
    const start = fundStart.get(p.fundId);
    if (!start || p.date < start) fundStart.set(p.fundId, p.date);
  }

  const inside = (d: string) => d >= from && d <= to;
  const byFundDay = new Map<string, number>();
  const add = (fund: string, date: string, value: number) => {
    const key = `${fund}|${date}`;
    byFundDay.set(key, (byFundDay.get(key) ?? 0) + value);
  };

  for (const series of byClass.values()) {
    series.sort((a, b) => a.date.localeCompare(b.date));
    const first = series[0];
    if (inside(first.date) && first.date > (fundStart.get(first.fundId) ?? first.date)) {
      if (first.quotaValue != null && first.quotaValue > 0) {
        add(first.fundId, first.date, (first.quotaCount ?? 0) * first.quotaValue);
      }
    }
    const events = new Set(quotaEvents(series).map((e) => e.date));
    for (let i = 1; i < series.length; i++) {
      const before = series[i - 1];
      const after = series[i];
      if (!inside(after.date)) continue;
      if (before.source !== after.source || events.has(after.date)) continue;
      const countBefore = before.quotaCount ?? 0;
      const delta = (after.quotaCount ?? 0) - countBefore;
      if (Math.abs(delta) <= Math.abs(countBefore) * 1e-6) continue;
      const quota =
        after.quotaValue != null && after.quotaValue > 0 ? after.quotaValue : before.quotaValue;
      if (quota == null || quota <= 0) continue;
      add(after.fundId, after.date, delta * quota);
    }
  }

  for (const [key, value] of byFundDay) {
    const month = months.get(key.slice(key.lastIndexOf('|') + 1, key.lastIndexOf('|') + 8));
    if (!month) continue;
    if (value > 0) month.inflows += value;
    else month.outflows += value;
    month.net += value;
  }
  return [...months.values()];
}
