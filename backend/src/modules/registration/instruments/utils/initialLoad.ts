import {
  DESK_OF_CATEGORY,
  INSTRUMENT_CATEGORIES,
  MOLD_OF_CATEGORY,
  type AnbimaAssetClass,
  type DataSource,
  type Desk,
  type IdentifierKind,
  type InstrumentCategory,
  type InstrumentMold,
} from '../types/instrument.types';

import { deriveIdentity, ownerKey } from './derive';
import {
  foldLabel,
  isGenericRepoLabel,
  publicBondFromLabel,
  publicBondName,
  realIsin,
  SELIC_TYPE_CODES,
} from './identifiers';

/* ------------------------- entrada: a exportação ------------------------- */

/** Uma forma de o papel aparecer numa fonte (`instrumentos.json` → `aparicoes`). */
export interface LegacyAppearance {
  fonte: string;
  classe_anbima: string;
  descricao: string;
  isin: string | null;
  codigo: string | null;
  emissor_cnpj: string | null;
  posicoes: number;
  desde: string;
  ate: string;
}

/** Um ativo do sistema anterior (`instrumentos.json`). */
export interface LegacyInstrument {
  id_sistema_anterior: string;
  nome: string;
  categoria: string;
  emissor_cnpj: string | null;
  criado_em: string;
  alterado_por: string | null;
  aparicoes: LegacyAppearance[];
}

/** As decisões do usuário sobre o dado antes da carga (pacote, "Decisões do usuário"). */
export interface LoadDecisions {
  /** Nomes dados por fichas de teste: o instrumento entra, o nome não. */
  ignoredSheetNames: string[];
  /** ISINs das classes dos fundos da casa (suspeitos em título privado). */
  houseClassIsins: string[];
}

/* ----------------------------- saída: o plano ----------------------------- */

export interface PlannedIdentifier {
  kind: IdentifierKind;
  value: string;
  /** Fonte que trouxe o identificador; o rótulo só vale para ela. */
  source: DataSource;
  firstSeen: string;
  lastSeen: string;
}

export interface PlannedInstrument {
  legacyId: string;
  /** O nome como estava no sistema anterior, para saber se o nome foi gerado aqui. */
  legacyName: string;
  name: string;
  category: InstrumentCategory;
  mold: InstrumentMold;
  desk: Desk;
  issuerCnpj: string | null;
  /** De onde veio o CNPJ do emissor: do ativo no sistema anterior ou de uma aparição. */
  issuerSource: DataSource;
  identifiers: PlannedIdentifier[];
  /** Proveniência da carga: "sistema anterior", com a data de criação de lá. */
  provenance: { source: 'sistema_anterior'; createdAt: string; author: string | null };
}

export interface UnionProposal {
  /** Instrumento que fica (o que tem ISIN), ou `null` quando o analista precisa escolher. */
  targetLegacyId: string | null;
  legacyIds: string[];
  reason: 'mesmo_rotulo' | 'mesma_classe_pelo_nome' | 'classe_a_confirmar';
  /** Candidatos para o analista, quando não há destino sugerido. */
  candidates: string[];
}

export type LoadPendency =
  | { kind: 'conflito_de_identificador'; identifier: string; legacyIds: string[] }
  | { kind: 'isin_suspeito_descartado'; legacyId: string; isin: string }
  | { kind: 'cota_sem_cnpj'; legacyId: string; name: string }
  | { kind: 'conflito_de_emissor'; legacyId: string; cnpjs: string[] };

export interface InitialLoadPlan {
  instruments: PlannedInstrument[];
  /** Linhas do sistema anterior que não são papel: viram operação de caixa. */
  cashOperations: { legacyId: string; label: string }[];
  /** Código compartilhado por lotes de ISINs diferentes: não identifica nenhum deles. */
  sharedCodes: { kind: IdentifierKind; value: string; legacyIds: string[] }[];
  unionProposals: UnionProposal[];
  pendencies: LoadPendency[];
}

/* ------------------------------- o plano ------------------------------- */

const KNOWN_SOURCES: ReadonlySet<string> = new Set(['xml_anbima', 'memoria_de_calculo']);
const QUOTA_CATEGORIES: ReadonlySet<InstrumentCategory> = new Set([
  'cota_fidc',
  'cota_fii',
  'cota_fundo',
]);
const CATEGORY_SET: ReadonlySet<string> = new Set(INSTRUMENT_CATEGORIES);

const asSource = (value: string): DataSource =>
  KNOWN_SOURCES.has(value) ? (value as DataSource) : 'sistema_anterior';

const asCategory = (value: string): InstrumentCategory =>
  CATEGORY_SET.has(value) ? (value as InstrumentCategory) : 'credito_outro';

const asAssetClass = (value: string): AnbimaAssetClass => value as AnbimaAssetClass;

const formatCnpj = (cnpj: string): string =>
  cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

/** As aparições mais frequentes primeiro: a forma dominante dá o nome. */
const byFrequency = (appearances: LegacyAppearance[]): LegacyAppearance[] =>
  [...appearances].sort((a, b) => b.posicoes - a.posicoes);

function plannedName(
  legacy: LegacyInstrument,
  category: InstrumentCategory,
  identifiers: PlannedIdentifier[],
  ignoredNames: ReadonlySet<string>,
): string {
  if (category === 'titulo_publico') {
    const isin = identifiers.find((i) => i.kind === 'isin')?.value ?? null;
    const byLabel = publicBondFromLabel(legacy.nome);
    if (byLabel) {
      return publicBondName(SELIC_TYPE_CODES[byLabel.selicCode], byLabel.maturity, isin);
    }
    const selicCode = /^\d{6}/.exec(legacy.nome)?.[0] ?? '';
    return publicBondName(SELIC_TYPE_CODES[selicCode] ?? 'Título público', null, isin);
  }

  const name = legacy.nome.trim();
  const meaningless =
    !name || ignoredNames.has(name) || realIsin(name) !== null || /^BR0+$/.test(name);
  if (!meaningless) return name;

  const fallback = byFrequency(legacy.aparicoes)
    .map((appearance) => appearance.descricao.trim())
    .find((description) => description && !/^BR0+$/.test(description) && !realIsin(description));
  if (fallback) return fallback;
  return legacy.emissor_cnpj
    ? `Cota sem classe identificada (${formatCnpj(legacy.emissor_cnpj)})`
    : name;
}

/** Os identificadores do instrumento, a partir de todas as formas em que ele apareceu. */
function plannedIdentifiers(
  legacy: LegacyInstrument,
  houseClassIsins: ReadonlySet<string>,
): { identifiers: PlannedIdentifier[]; discarded: string[] } {
  const merged = new Map<string, PlannedIdentifier>();
  const discarded = new Set<string>();

  for (const appearance of legacy.aparicoes) {
    const source = asSource(appearance.fonte);
    const { identifiers, discardedIsin } = deriveIdentity(
      {
        source,
        assetClass: asAssetClass(appearance.classe_anbima),
        description: appearance.descricao,
        isin: appearance.isin,
        code: appearance.codigo,
      },
      houseClassIsins,
    );
    if (discardedIsin) discarded.add(discardedIsin);

    for (const identifier of identifiers) {
      const key = ownerKey(identifier);
      const current = merged.get(key);
      if (!current) {
        merged.set(key, {
          kind: identifier.kind,
          value: identifier.value,
          source,
          firstSeen: appearance.desde,
          lastSeen: appearance.ate,
        });
        continue;
      }
      if (appearance.desde < current.firstSeen) current.firstSeen = appearance.desde;
      if (appearance.ate > current.lastSeen) current.lastSeen = appearance.ate;
    }
  }
  return { identifiers: [...merged.values()], discarded: [...discarded] };
}

/**
 * O CNPJ do emissor. O sistema anterior guardava o da forma mais frequente, e a memória quase
 * nunca traz emissor: 25 papéis ficavam sem o CNPJ que o XML trazia. Aqui o vazio de uma
 * fonte não apaga o preenchido de outra (regra de dado 3). CNPJs diferentes entre fontes não
 * se resolvem sozinhos: o do ativo fica, e o conflito vira pendência.
 */
function plannedIssuer(item: LegacyInstrument): {
  cnpj: string | null;
  source: DataSource;
  conflict: string[];
} {
  const seen = byFrequency(item.aparicoes).filter((a) => a.emissor_cnpj);
  const distinct = [...new Set(seen.map((a) => a.emissor_cnpj as string))];
  if (item.emissor_cnpj) {
    const all = [...new Set([item.emissor_cnpj, ...distinct])];
    return {
      cnpj: item.emissor_cnpj,
      source: 'sistema_anterior',
      conflict: all.length > 1 ? all : [],
    };
  }
  if (distinct.length === 0) return { cnpj: null, source: 'sistema_anterior', conflict: [] };
  return {
    cnpj: distinct.length === 1 ? distinct[0] : null,
    source: asSource(seen[0].fonte),
    conflict: distinct.length > 1 ? distinct : [],
  };
}

/* ----------------------------- classes de cota ----------------------------- */

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };

/**
 * A classe que o nome de uma cota sugere: `mezanino`, `subordinada`, `senior-<n>` ou
 * `senior` (sem número, ambígua). É só sugestão para a lista do analista.
 */
export function trancheFromName(name: string): string | null {
  const text = foldLabel(name).replace(/[–-]/g, ' ');
  if (/\bmez/.test(text)) return 'mezanino';
  if (/\bsub\b|subordinad/.test(text)) return 'subordinada';
  const match = /\b(?:senior|sr)(?:\s*(\d|iv|v|i{1,3})\b|(v)\b)?/.exec(text);
  if (!match) return null;
  const number = match[1] ?? match[2];
  if (!number) return 'senior';
  const value = /^\d$/.test(number) ? Number(number) : ROMAN[number];
  return `senior-${value}`;
}

function proposeQuotaUnions(
  instruments: PlannedInstrument[],
  legacyById: Map<string, LegacyInstrument>,
): UnionProposal[] {
  const proposals: UnionProposal[] = [];
  const byIssuer = new Map<string, PlannedInstrument[]>();
  for (const instrument of instruments) {
    if (!QUOTA_CATEGORIES.has(instrument.category) || !instrument.issuerCnpj) continue;
    byIssuer.set(instrument.issuerCnpj, [
      ...(byIssuer.get(instrument.issuerCnpj) ?? []),
      instrument,
    ]);
  }

  for (const group of byIssuer.values()) {
    const withIsin = group.filter((i) => i.identifiers.some((id) => id.kind === 'isin'));
    const withoutIsin = group.filter((i) => !withIsin.includes(i));
    if (withoutIsin.length === 0 || group.length < 2) continue;

    const trancheOf = (instrument: PlannedInstrument): string | null => {
      const legacy = legacyById.get(instrument.legacyId);
      const names = [instrument.name, ...(legacy?.aparicoes.map((a) => a.descricao) ?? [])];
      return names.map(trancheFromName).find((t) => t && t !== 'senior') ?? null;
    };

    const byTranche = new Map<string, PlannedInstrument[]>();
    const unknown: PlannedInstrument[] = [];
    for (const instrument of group) {
      const tranche = trancheOf(instrument);
      if (tranche) byTranche.set(tranche, [...(byTranche.get(tranche) ?? []), instrument]);
      else if (!withIsin.includes(instrument)) unknown.push(instrument);
    }

    for (const members of byTranche.values()) {
      if (members.length < 2 || members.every((m) => withIsin.includes(m))) continue;
      const target = members.find((m) => withIsin.includes(m)) ?? null;
      proposals.push({
        targetLegacyId: target?.legacyId ?? null,
        legacyIds: members.map((m) => m.legacyId),
        reason: 'mesma_classe_pelo_nome',
        candidates: [],
      });
    }
    for (const instrument of unknown) {
      proposals.push({
        targetLegacyId: null,
        legacyIds: [instrument.legacyId],
        reason: 'classe_a_confirmar',
        candidates: withIsin.map((m) => m.legacyId),
      });
    }
  }
  return proposals;
}

/**
 * Plano da carga inicial do cadastro de instrumentos a partir da exportação do sistema
 * anterior. Função pura: não grava nada; o repository aplica o plano numa transação.
 *
 * - Cada ativo do sistema anterior vira um instrumento com UUID novo e proveniência
 *   "sistema anterior"; a chave de carteira (`assetIdKey`) não vem.
 * - Os identificadores saem das aparições, pelas regras de `deriveIdentity`.
 * - As grafias genéricas de compromissada viram operação de caixa.
 * - Nada é unido sozinho: as uniões saem como proposta para o analista aprovar.
 */
export function planInitialLoad(
  legacy: LegacyInstrument[],
  decisions: LoadDecisions,
): InitialLoadPlan {
  const houseClassIsins = new Set(decisions.houseClassIsins);
  const ignoredNames = new Set(decisions.ignoredSheetNames);
  const plan: InitialLoadPlan = {
    instruments: [],
    cashOperations: [],
    sharedCodes: [],
    unionProposals: [],
    pendencies: [],
  };

  for (const item of legacy) {
    if (isGenericRepoLabel(item.nome)) {
      plan.cashOperations.push({ legacyId: item.id_sistema_anterior, label: item.nome });
      continue;
    }
    const category = asCategory(item.categoria);
    const issuer = plannedIssuer(item);
    if (issuer.conflict.length > 1) {
      plan.pendencies.push({
        kind: 'conflito_de_emissor',
        legacyId: item.id_sistema_anterior,
        cnpjs: issuer.conflict,
      });
    }
    const { identifiers, discarded } = plannedIdentifiers(item, houseClassIsins);
    for (const isin of discarded) {
      plan.pendencies.push({
        kind: 'isin_suspeito_descartado',
        legacyId: item.id_sistema_anterior,
        isin,
      });
    }
    plan.instruments.push({
      legacyId: item.id_sistema_anterior,
      legacyName: item.nome,
      name: plannedName(item, category, identifiers, ignoredNames),
      category,
      mold: MOLD_OF_CATEGORY[category],
      desk: DESK_OF_CATEGORY[category],
      issuerCnpj: issuer.cnpj,
      issuerSource: issuer.source,
      identifiers,
      provenance: {
        source: 'sistema_anterior',
        createdAt: item.criado_em,
        author: item.alterado_por,
      },
    });
    if (
      QUOTA_CATEGORIES.has(category) &&
      !issuer.cnpj &&
      !identifiers.some((i) => i.kind === 'isin')
    ) {
      plan.pendencies.push({
        kind: 'cota_sem_cnpj',
        legacyId: item.id_sistema_anterior,
        name: item.nome,
      });
    }
  }

  resolveSharedIdentifiers(plan);

  const legacyById = new Map(legacy.map((item) => [item.id_sistema_anterior, item]));
  plan.unionProposals.push(...proposeQuotaUnions(plan.instruments, legacyById));
  return plan;
}

/**
 * Identificador com mais de um dono, depois de montar todos os instrumentos:
 * - o mesmo rótulo na mesma fonte é o mesmo papel com outra caixa ("Warren Cash Clash"):
 *   proposta de união;
 * - o mesmo código em papéis de ISINs diferentes são lotes (IFCM1): o código sai dos dois
 *   e fica registrado como compartilhado;
 * - o resto é conflito, com dono para resolver.
 */
function resolveSharedIdentifiers(plan: InitialLoadPlan): void {
  const owners = new Map<
    string,
    { kind: IdentifierKind; value: string; instruments: Set<PlannedInstrument> }
  >();
  for (const instrument of plan.instruments) {
    for (const identifier of instrument.identifiers) {
      const key = ownerKey(identifier);
      const entry = owners.get(key) ?? {
        kind: identifier.kind,
        value: identifier.value,
        instruments: new Set(),
      };
      entry.instruments.add(instrument);
      owners.set(key, entry);
    }
  }

  for (const { kind, value, instruments } of owners.values()) {
    const unique = [...instruments];
    if (unique.length < 2) continue;
    const legacyIds = unique.map((i) => i.legacyId);

    if (kind === 'rotulo_fonte') {
      plan.unionProposals.push({
        targetLegacyId: null,
        legacyIds,
        reason: 'mesmo_rotulo',
        candidates: [],
      });
      continue;
    }

    const isinSets = unique.map(
      (i) => new Set(i.identifiers.filter((id) => id.kind === 'isin').map((id) => id.value)),
    );
    const lots = kind !== 'isin' && isinSets.every((set) => set.size > 0);
    if (lots) {
      for (const instrument of unique) {
        instrument.identifiers = instrument.identifiers.filter(
          (i) => !(i.kind === kind && i.value === value),
        );
      }
      plan.sharedCodes.push({ kind, value, legacyIds });
      continue;
    }
    plan.pendencies.push({
      kind: 'conflito_de_identificador',
      identifier: `${kind}:${value}`,
      legacyIds,
    });
  }
}
