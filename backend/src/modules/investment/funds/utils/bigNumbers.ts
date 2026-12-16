/**
 * Big Numbers da gestora (pacote dashboard-geral): AUM, quebras, receita de gestão estimada e a
 * gestora de cada fundo. Funções puras, portadas de `carteiras-helpers` do sistema anterior com os
 * testes; `quotaEvents` foi reescrita a partir da regra e dos testes do pacote
 * carteiras-reconstrucao, porque o código dela não veio. A captação não é calculada aqui: é a
 * registrada nos fundos (`@shared/domain/capitalFlows`); a estimativa por variação de cotas saiu
 * em 26/11/2026, porque captação não se deduz do crescimento do PL.
 */

export const BIG_NUMBERS_VERSION = '1.0.0';

export const MANAGER_NOT_INFORMED = 'nao_informada';
export const MANAGER_NOT_INFORMED_LABEL = 'Gestora não informada';

// O tipo de fundo do gráfico é o perfil do Enquadramento (`shared/domain/compliance/policy`):
// FII (1353 e 374) somam juntos, e FIAGRO, que divide o 374 com o FII, entra pela configuração.

/* ------------------------------------ AUM ------------------------------------ */

export interface ClassPositionPoint {
  fundId: string;
  classId: string;
  date: string;
  netAssets: number;
}

/**
 * A carteira vigente de cada subclasse numa data: a mais recente em ou antes dela (regra 1). É por
 * subclasse, não por fundo: pegar a mais recente por fundo sumia com a subclasse irmã.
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
 * AUM bruto numa data: a soma do PL da carteira vigente de cada subclasse (decisão do usuário de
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

export interface FundLine<M> {
  fundId: string;
  fundName: string;
  manager: M | null;
  /** Quantas subclasses do fundo entram no AUM. */
  classCount: number;
  /** A carteira mais antiga entre as subclasses: é a que atrasa o fundo. */
  date: string;
  stale: boolean;
  netAssets: number;
  /** A participação no AUM, de 0 a 100. */
  pct: number;
}

/**
 * Junta as subclasses de cada fundo numa linha só (subclasses diferentes são um mesmo fundo), com o PL
 * somado e o % do AUM total. Ordena pelo PL, do maior para o menor.
 */
export function byFund<M>(
  classes: {
    fundId: string;
    fundName: string;
    manager: M | null;
    date: string;
    stale: boolean;
    netAssets: number;
  }[],
): FundLine<M>[] {
  const funds = new Map<string, Omit<FundLine<M>, 'pct'>>();
  for (const c of classes) {
    const current = funds.get(c.fundId);
    if (!current) {
      funds.set(c.fundId, {
        fundId: c.fundId,
        fundName: c.fundName,
        manager: c.manager,
        classCount: 1,
        date: c.date,
        stale: c.stale,
        netAssets: c.netAssets,
      });
      continue;
    }
    current.classCount += 1;
    current.netAssets += c.netAssets;
    current.stale = current.stale || c.stale;
    if (c.date < current.date) current.date = c.date;
  }
  const total = [...funds.values()].reduce((s, f) => s + f.netAssets, 0) || 1;
  return [...funds.values()]
    .map((f) => ({ ...f, pct: (f.netAssets / total) * 100 }))
    .sort((a, b) => b.netAssets - a.netAssets);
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
 * Receita de gestão estimada: Σ PL × taxa de gestão anual, por subclasse. PL sem taxa não vira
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

/* ------------------------------------ eventos de cota ------------------------------------ */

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
