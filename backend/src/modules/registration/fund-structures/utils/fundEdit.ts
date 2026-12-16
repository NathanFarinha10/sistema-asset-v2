import type { ClassKind } from '../types/fundStructure.types';

import {
  applyClassSheetPatch,
  applyFundSheetPatch,
  emptyFundSheet,
  sheetSources,
  type ClassSheet,
  type ClassSheetPatch,
  type FundSheet,
  type FundSheetPatch,
} from './fundSheet';

/**
 * A escrita manual de Cadastro › Fundos e subclasses (ADR 0005; pacote cadastro-mestre, regras 15
 * e 16 e "Fundos, subclasses e fundo investido"). Funções puras: o que muda numa edição, a fonte
 * de cada grupo de campos e as pendências da fila que a edição resolve.
 */

// `type`, e não `interface`, para caber no JSON do Prisma.
export type FieldSource = { fonte: string; autor: string | null; em: string };

export interface Provider {
  cnpj: string | null;
  name: string | null;
}

/** Os campos de uma versão do fundo. As taxas são em % ao ano. */
export interface FundFields {
  name: string;
  anbimaTypeCode: string | null;
  manager: Provider;
  administrator: Provider;
  custodian: Provider;
  auditor: Provider;
  registrar: Provider;
  distributor: Provider;
  listed: boolean | null;
  /** Onde é listado (`LISTING_VENUES`); `listed` acompanha (27/11/2026). */
  listingVenue: string | null;
  ticker: string | null;
  /** O gestor do fundo, um usuário do sistema: o id. */
  portfolioManagerUserId: string | null;
  condominium: string | null;
  managementFee: number | null;
  administrationFee: number | null;
  custodyFee: number | null;
  applicationQuotaDays: number | null;
  applicationSettlementDays: number | null;
  redemptionQuotaDays: number | null;
  redemptionSettlementDays: number | null;
  termsDayCount: string | null;
  /** A ficha completa (pacote pagina-fundo): performance, listas fechadas, mínimos. */
  sheet: FundSheet;
}

/** O que a pessoa manda mudar: ausente não muda; nulo limpa. */
export type FundPatch = Partial<Omit<FundFields, 'name' | 'sheet'>> & {
  name?: string;
  sheet?: FundSheetPatch;
};

/**
 * Onde o fundo é listado (27/11/2026): bolsa (B3), balcão organizado (CETIP, o balcão da B3), balcão
 * não organizado ou não listado.
 */
export const LISTING_VENUES = ['bolsa', 'balcao_organizado', 'balcao', 'nao_listado'] as const;
export type ListingVenue = (typeof LISTING_VENUES)[number];

/** O `listed` que acompanha a listagem: nulo sem informação; verdadeiro em todos menos "não listado". */
export const listedOf = (venue: string | null): boolean | null =>
  venue === null ? null : venue !== 'nao_listado';

/** A listagem que vale para quem só tem o `listed` antigo: listado vira bolsa. */
export const venueOf = (listed: boolean | null, venue: string | null): string | null =>
  venue ?? (listed === null ? null : listed ? 'bolsa' : 'nao_listado');

export const PROVIDER_FIELDS = [
  'manager',
  'administrator',
  'custodian',
  'auditor',
  'registrar',
  'distributor',
] as const;

const FEE_FIELDS = ['managementFee', 'administrationFee', 'custodyFee'] as const;
const TERM_FIELDS = [
  'applicationQuotaDays',
  'applicationSettlementDays',
  'redemptionQuotaDays',
  'redemptionSettlementDays',
  'termsDayCount',
] as const;

/**
 * Os grupos de campos, como a carga inicial os registrou em `field_sources`: as três taxas têm
 * uma fonte só (`fees`), e os prazos também (`terms`).
 */
export const FUND_SOURCE_GROUPS = [
  'name',
  'anbimaTypeCode',
  ...PROVIDER_FIELDS,
  'listed',
  'ticker',
  'portfolioManagerUserId',
  'condominium',
  'fees',
  'terms',
] as const;
export type FundSourceGroup = (typeof FUND_SOURCE_GROUPS)[number];

const sameProvider = (a: Provider, b: Provider) => a.cnpj === b.cnpj && a.name === b.name;

export type FundEdit =
  | {
      ok: true;
      /** Os grupos que mudaram de valor ou foram confirmados. */
      changed: FundSourceGroup[];
      fields: FundFields;
      fieldSources: Record<string, FieldSource>;
      /** As pendências da fila que a edição resolve. */
      resolved: string[];
    }
  | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): FundEdit => ({ ok: false, code, message });

/**
 * Aplica a edição sobre a versão vigente. `confirm` são os grupos que a pessoa conferiu e
 * manteve: o valor não muda, mas a fonte passa a ser `manual` (é assim que a gestora achada
 * pelo nome deixa de ser palpite).
 */
export function applyFundEdit(
  current: FundFields,
  currentSources: Record<string, FieldSource>,
  patch: FundPatch,
  confirm: readonly FundSourceGroup[],
  by: { author: string | null; at: Date },
): FundEdit {
  const fields: FundFields = { ...current };
  const changed = new Set<FundSourceGroup>();

  // O nome do fundo é sempre em maiúsculas (pedido de 27/11/2026).
  const name = patch.name?.trim().toUpperCase();
  if (name !== undefined && name !== current.name) {
    fields.name = name;
    changed.add('name');
  }
  for (const key of [
    'anbimaTypeCode',
    'listed',
    'ticker',
    'portfolioManagerUserId',
    'condominium',
  ] as const) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    Object.assign(fields, { [key]: value });
    changed.add(key);
  }
  // A listagem manda: o `listed` antigo acompanha (e vale a listagem sozinha quando só ele veio).
  if (patch.listingVenue !== undefined) {
    if (
      patch.listingVenue !== null &&
      !(LISTING_VENUES as readonly string[]).includes(patch.listingVenue)
    ) {
      return refuse('LISTAGEM_INVALIDA', 'Listagem inválida.');
    }
    if (patch.listingVenue !== current.listingVenue) {
      fields.listingVenue = patch.listingVenue;
      changed.add('listed');
    }
    const listed = listedOf(fields.listingVenue);
    if (listed !== fields.listed) {
      fields.listed = listed;
      changed.add('listed');
    }
  } else if (patch.listed !== undefined && patch.listed !== current.listed) {
    fields.listingVenue = venueOf(patch.listed, null);
  }
  for (const key of PROVIDER_FIELDS) {
    const value = patch[key];
    if (value === undefined || sameProvider(value, current[key])) continue;
    fields[key] = value;
    changed.add(key);
  }
  for (const key of FEE_FIELDS) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    fields[key] = value;
    changed.add('fees');
  }
  for (const key of TERM_FIELDS) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    Object.assign(fields, { [key]: value });
    changed.add('terms');
  }

  // Fundo não listado não tem ticker.
  if (fields.listed !== true && fields.ticker) {
    if (patch.ticker) return refuse('TICKER_SEM_LISTAGEM', 'Só fundo listado tem ticker.');
    fields.ticker = null;
    changed.add('ticker');
  }
  const hasDays = TERM_FIELDS.some((key) => key !== 'termsDayCount' && fields[key] !== null);
  if (hasDays && !fields.termsDayCount) {
    return refuse('PRAZO_SEM_CONTAGEM', 'Diga se os prazos contam em dias úteis ou corridos.');
  }
  if (!hasDays && fields.termsDayCount) {
    fields.termsDayCount = null;
    changed.add('terms');
  }
  for (const key of PROVIDER_FIELDS) {
    if (fields[key].name && !fields[key].cnpj) {
      return refuse(
        'PRESTADOR_SEM_CNPJ',
        'O prestador se identifica pelo CNPJ: informe o CNPJ junto com o nome.',
      );
    }
  }
  for (const group of confirm) changed.add(group);

  let sheetChanged: string[] = [];
  if (patch.sheet) {
    const sheet = applyFundSheetPatch(current.sheet, patch.sheet);
    if ('error' in sheet) return refuse(sheet.error.code, sheet.error.message);
    fields.sheet = sheet.sheet;
    sheetChanged = sheet.changed;
  }

  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = sheetSources(currentSources, sheetChanged, by);
  for (const group of changed) fieldSources[group] = manual;

  const resolved: string[] = [];
  if (changed.has('manager') && fields.manager.cnpj) {
    resolved.push('gestora_pelo_nome', 'fundo_sem_gestora');
  }
  if (changed.has('fees') && FEE_FIELDS.some((key) => fields[key] !== null)) {
    resolved.push('taxas_a_confirmar');
  }
  return {
    ok: true,
    changed: [...changed, ...sheetChanged.map((g) => `ficha.${g}` as FundSourceGroup)],
    fields,
    fieldSources,
    resolved,
  };
}

const NO_PROVIDER: Provider = { cnpj: null, name: null };

export const emptyFund = (name: string): FundFields => ({
  name,
  anbimaTypeCode: null,
  manager: NO_PROVIDER,
  administrator: NO_PROVIDER,
  custodian: NO_PROVIDER,
  auditor: NO_PROVIDER,
  registrar: NO_PROVIDER,
  distributor: NO_PROVIDER,
  listed: null,
  listingVenue: null,
  ticker: null,
  portfolioManagerUserId: null,
  condominium: null,
  managementFee: null,
  administrationFee: null,
  custodyFee: null,
  applicationQuotaDays: null,
  applicationSettlementDays: null,
  redemptionQuotaDays: null,
  redemptionSettlementDays: null,
  termsDayCount: null,
  sheet: emptyFundSheet(),
});

/* ------------------------------------ subclasses ------------------------------------ */

/** Os campos de uma versão da subclasse. As taxas nulas valem as do fundo. */
export interface ClassFields {
  name: string;
  kind: ClassKind;
  /** `decisao`, `classe_unica` ou `nome` (sugestão a confirmar). */
  kindSource: string;
  managementFee: number | null;
  administrationFee: number | null;
  custodyFee: number | null;
  /** A ficha da subclasse: nulo = vale o do fundo (pacote pagina-fundo, regra 4). */
  sheet: ClassSheet;
}

/** O tipo não entra aqui: mudar o tipo de uma subclasse passa por aprovação. */
export type ClassPatch = Partial<Omit<ClassFields, 'kind' | 'kindSource' | 'sheet'>> & {
  sheet?: ClassSheetPatch;
};

export function applyClassEdit(
  current: ClassFields,
  currentSources: Record<string, FieldSource>,
  patch: ClassPatch,
  by: { author: string | null; at: Date },
):
  | { changed: string[]; fields: ClassFields; fieldSources: Record<string, FieldSource> }
  | { error: { code: string; message: string } } {
  const fields: ClassFields = { ...current };
  const changed = new Set<string>();
  if (patch.name !== undefined && patch.name !== current.name) {
    fields.name = patch.name;
    changed.add('name');
  }
  for (const key of FEE_FIELDS) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    fields[key] = value;
    changed.add('fees');
  }
  let sheetChanged: string[] = [];
  if (patch.sheet) {
    const sheet = applyClassSheetPatch(current.sheet, patch.sheet);
    if ('error' in sheet) return { error: sheet.error };
    fields.sheet = sheet.sheet;
    sheetChanged = sheet.changed;
  }
  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = sheetSources(currentSources, sheetChanged, by);
  for (const group of changed) fieldSources[group] = manual;
  return {
    changed: [...changed, ...sheetChanged.map((g) => `ficha.${g}`)],
    fields,
    fieldSources,
  };
}

export type ClassCheck = { ok: true } | { ok: false; code: string; message: string };

/**
 * A subclasse nova cabe na estrutura do fundo? A classe única é única: não convive com outra
 * subclasse aberta, e um fundo com subclasses não ganha uma "única".
 */
export function checkNewClass(kind: ClassKind, openKinds: readonly string[]): ClassCheck {
  if (kind === 'unica' && openKinds.length > 0) {
    return {
      ok: false,
      code: 'CLASSE_UNICA_COM_OUTRAS',
      message: 'O fundo já tem subclasse aberta: a classe única não convive com outras.',
    };
  }
  if (kind !== 'unica' && openKinds.includes('unica')) {
    return {
      ok: false,
      code: 'FUNDO_DE_CLASSE_UNICA',
      message:
        'O fundo é de classe única. Encerre a classe única antes de criar subclasses com senioridade.',
    };
  }
  return { ok: true };
}

/** A mudança de tipo faz sentido? A única não vira outra coisa enquanto for a única subclasse. */
export function checkKindChange(
  current: ClassKind,
  next: ClassKind,
  otherOpenKinds: readonly string[],
): ClassCheck {
  if (current === next) {
    return { ok: false, code: 'SEM_MUDANCA', message: 'A subclasse já tem esse tipo.' };
  }
  if (next === 'unica' && otherOpenKinds.length > 0) {
    return {
      ok: false,
      code: 'CLASSE_UNICA_COM_OUTRAS',
      message: 'O fundo tem outras subclasses abertas: esta não pode ser a classe única.',
    };
  }
  return { ok: true };
}
