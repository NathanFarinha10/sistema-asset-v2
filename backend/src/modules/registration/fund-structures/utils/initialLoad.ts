import type { ClassKind } from '../types/fundStructure.types';

import { classDisplayName, suggestClassKind } from './classes';
import { resolveFundManagers, type FundManager, type ManagerSheet } from './managers';

/* ------------------------- entrada: a exportação ------------------------- */

interface LegacyParty {
  nome: string | null;
  cnpj: string | null;
}

/** Um fundo do sistema anterior (`fundos.json`). */
export interface LegacyFund {
  cnpj: string;
  nome_cadastro: string | null;
  nomes_por_fonte: { nome: string; fonte: string; desde: string; ate: string }[];
  prestadores_ultima_carteira: {
    data: string;
    fonte: string;
    tipo_fundo: string | null;
    administrador: LegacyParty;
    gestor: LegacyParty;
    custodiante: LegacyParty;
  } | null;
  ficha_manual: {
    alterado_em: string;
    alterado_por: string | null;
    campos: Record<string, unknown>;
  } | null;
  classes: {
    chave: string;
    chave_provisoria: boolean;
    isin: string | null;
    nomes: string[];
    fontes: string[];
    desde: string;
    ate: string;
    pl_ultimo: number | null;
    ficha_manual: { tipo: string | null; alterado_em: string; alterado_por: string | null } | null;
  }[];
}

/** As decisões do usuário (pacote cadastro-mestre, "Decisões do usuário"). */
export interface FundLoadDecisions {
  /** Tipo e nome confirmados por subclasse (chave da subclasse); vale sobre a ficha e o nome. */
  classOverrides: Record<string, { kind: ClassKind; name: string }>;
  /** Campos da ficha do fundo que são dado de teste e não entram (`{ cnpj: [campo] }`). */
  ignoredSheetFields: Record<string, string[]>;
  /** Fundos cujas taxas da ficha só entram depois de confirmadas. */
  feesToConfirm: string[];
}

/* ----------------------------- saída: o plano ----------------------------- */

export interface PlannedParty {
  cnpj: string | null;
  name: string | null;
}

export type FieldSource = { fonte: string; autor: string | null; em: string };

export interface PlannedClass {
  /** Chave da subclasse no sistema anterior (ISIN, vazio ou `MEMORIA-…`). */
  legacyKey: string;
  kind: ClassKind;
  /** De onde veio o tipo: decisão do usuário, classe única ou sugestão pelo nome. */
  kindSource: 'decisao' | 'classe_unica' | 'nome';
  name: string;
  isin: string | null;
  provisionalKey: string | null;
  /** Os nomes que cada fonte deu à subclasse, com o período. */
  labels: { source: string; name: string }[];
  validFrom: string;
  /** Subclasse encerrada (zerada antes do fim do fundo): vale até o dia seguinte ao último. */
  validTo: string | null;
}

export interface PlannedFund {
  cnpj: string;
  name: string;
  nameSource: 'ficha' | 'memoria_de_calculo' | 'xml_anbima';
  anbimaTypeCode: string | null;
  manager: FundManager | null;
  administrator: PlannedParty | null;
  custodian: PlannedParty | null;
  listed: boolean | null;
  ticker: string | null;
  condominium: string | null;
  /** Taxas em % ao ano, da ficha manual. */
  fees: { management: number | null; administration: number | null; custody: number | null };
  /** Os nomes do fundo em cada fonte, com o período (histórico de nome). */
  labels: { source: string; name: string; from: string; to: string }[];
  validFrom: string;
  fieldSources: Record<string, FieldSource>;
  classes: PlannedClass[];
}

export type FundLoadPendency =
  | { kind: 'taxas_a_confirmar'; fundCnpj: string; fees: Record<string, number> }
  | { kind: 'gestora_pelo_nome'; fundCnpj: string; managerCnpj: string }
  | { kind: 'fundo_sem_gestora'; fundCnpj: string }
  | {
      kind: 'classe_com_isin_de_preenchimento';
      fundCnpj: string;
      from: string;
      to: string;
      suggestedClassKey: string | null;
    }
  | { kind: 'tipo_de_classe_sugerido'; fundCnpj: string; classKey: string; classKind: ClassKind };

export interface FundLoadPlan {
  funds: PlannedFund[];
  pendencies: FundLoadPendency[];
}

/* ------------------------------- o plano ------------------------------- */

const PLACEHOLDER_ISIN = /^BR0{6,}$|^0+$/;

const nextDay = (day: string): string => {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;
const num = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const bool = (value: unknown): boolean | null => (typeof value === 'boolean' ? value : null);

const party = (value: LegacyParty | undefined): PlannedParty | null =>
  value && (value.cnpj || value.nome) ? { cnpj: value.cnpj, name: value.nome } : null;

/** O nome do fundo: o do cadastro (`fund_infos`) → o da memória → o do XML (regra 15). */
function fundName(fund: LegacyFund): { name: string; source: PlannedFund['nameSource'] } {
  if (fund.nome_cadastro?.trim()) return { name: fund.nome_cadastro.trim(), source: 'ficha' };
  const newest = (source: string) =>
    [...fund.nomes_por_fonte]
      .filter((n) => n.fonte === source)
      .sort((a, b) => b.ate.localeCompare(a.ate))[0];
  const fromMemory = newest('memoria_de_calculo');
  if (fromMemory) return { name: fromMemory.nome, source: 'memoria_de_calculo' };
  return { name: newest('xml_anbima')?.nome ?? fund.cnpj, source: 'xml_anbima' };
}

function planClasses(
  fund: LegacyFund,
  decisions: FundLoadDecisions,
  pendencies: FundLoadPendency[],
): PlannedClass[] {
  const real = fund.classes.filter((c) => !PLACEHOLDER_ISIN.test(c.chave));
  const placeholders = fund.classes.filter((c) => PLACEHOLDER_ISIN.test(c.chave));

  for (const placeholder of placeholders) {
    // Subclasse chaveada por ISIN de preenchimento: não é identidade. Se o fundo tem uma subclasse
    // só, ela é a sugestão; a decisão fica com o analista.
    pendencies.push({
      kind: 'classe_com_isin_de_preenchimento',
      fundCnpj: fund.cnpj,
      from: placeholder.desde,
      to: placeholder.ate,
      suggestedClassKey: real.length === 1 ? real[0].chave : null,
    });
  }

  const fundEnd =
    real
      .map((c) => c.ate)
      .sort()
      .at(-1) ?? '';
  const single = real.length === 1;

  return real.map((legacyClass): PlannedClass => {
    const sourceName = legacyClass.nomes[0] ?? fund.cnpj;
    const override = decisions.classOverrides[legacyClass.chave];
    let kind: ClassKind;
    let kindSource: PlannedClass['kindSource'];
    if (override) {
      kind = override.kind;
      kindSource = 'decisao';
    } else if (single) {
      kind = 'unica';
      kindSource = 'classe_unica';
    } else {
      kind = suggestClassKind(sourceName) ?? 'senior';
      kindSource = 'nome';
      pendencies.push({
        kind: 'tipo_de_classe_sugerido',
        fundCnpj: fund.cnpj,
        classKey: legacyClass.chave,
        classKind: kind,
      });
    }
    const closed = (legacyClass.pl_ultimo ?? 0) === 0 && legacyClass.ate < fundEnd;
    return {
      legacyKey: legacyClass.chave,
      kind,
      kindSource,
      name: override?.name ?? classDisplayName(kind, sourceName),
      isin:
        legacyClass.chave_provisoria || !legacyClass.isin || PLACEHOLDER_ISIN.test(legacyClass.isin)
          ? null
          : legacyClass.isin,
      provisionalKey: legacyClass.chave_provisoria ? legacyClass.chave : null,
      labels: legacyClass.nomes.map((name) => ({ source: legacyClass.fontes.join('+'), name })),
      validFrom: legacyClass.desde,
      validTo: closed ? nextDay(legacyClass.ate) : null,
    };
  });
}

/**
 * Plano da carga inicial de fundos e subclasses a partir da exportação do sistema anterior.
 * Função pura: não grava nada.
 *
 * - O fundo é o CNPJ; o nome segue a precedência ficha → memória → XML, e os outros nomes
 *   ficam como histórico por fonte.
 * - A gestora sai de `resolveFundManagers` (ficha → carteira → nome único).
 * - Prestadores vêm do cabeçalho da carteira mais recente; taxas, listagem e condomínio, da
 *   ficha manual, salvo os campos de teste e as taxas a confirmar.
 * - A subclasse se identifica pelo ISIN (ou pela chave provisória da memória); o tipo vem da
 *   decisão do usuário, da classe única ou, só como sugestão, do nome.
 */
export function planFundLoad(legacy: LegacyFund[], decisions: FundLoadDecisions): FundLoadPlan {
  const pendencies: FundLoadPendency[] = [];

  const sheets = new Map<string, ManagerSheet>();
  for (const fund of legacy) {
    const fields = fund.ficha_manual?.campos ?? {};
    if (text(fields.managerCnpj) || text(fields.managerName)) {
      sheets.set(fund.cnpj, {
        managerCnpj: text(fields.managerCnpj),
        managerName: text(fields.managerName),
      });
    }
  }
  const managers = resolveFundManagers(
    legacy.map((fund) => ({
      fundCnpj: fund.cnpj,
      date: fund.prestadores_ultima_carteira?.data ?? '',
      managerCnpj: fund.prestadores_ultima_carteira?.gestor.cnpj ?? null,
      managerName: fund.prestadores_ultima_carteira?.gestor.nome ?? null,
    })),
    sheets,
  );

  const funds = legacy.map((fund): PlannedFund => {
    const ignored = new Set(decisions.ignoredSheetFields[fund.cnpj] ?? []);
    const fields = Object.fromEntries(
      Object.entries(fund.ficha_manual?.campos ?? {}).filter(([field]) => !ignored.has(field)),
    );
    const feesPending = decisions.feesToConfirm.includes(fund.cnpj);
    const sheetFees = {
      management: num(fields.taxaGestao),
      administration: num(fields.taxaAdm),
      custody: num(fields.taxaCustodia),
    };
    if (feesPending) {
      const pending = Object.fromEntries(
        Object.entries(sheetFees).filter(([, v]) => v !== null),
      ) as Record<string, number>;
      pendencies.push({ kind: 'taxas_a_confirmar', fundCnpj: fund.cnpj, fees: pending });
    }

    const manager = managers.get(fund.cnpj) ?? null;
    if (!manager) pendencies.push({ kind: 'fundo_sem_gestora', fundCnpj: fund.cnpj });
    else if (manager.resolvedBy === 'nome') {
      pendencies.push({
        kind: 'gestora_pelo_nome',
        fundCnpj: fund.cnpj,
        managerCnpj: manager.cnpj,
      });
    }

    const header = fund.prestadores_ultima_carteira;
    const sheetSource: FieldSource = {
      fonte: 'sistema_anterior (ficha do fundo)',
      autor: fund.ficha_manual?.alterado_por ?? null,
      em: fund.ficha_manual?.alterado_em ?? '',
    };
    const headerSource: FieldSource = {
      fonte: header?.fonte ?? 'sistema_anterior',
      autor: null,
      em: header?.data ?? '',
    };
    const { name, source } = fundName(fund);
    const classes = planClasses(fund, decisions, pendencies);
    const fees = feesPending
      ? { management: null, administration: null, custody: null }
      : sheetFees;

    const fieldSources: Record<string, FieldSource> = {
      name: source === 'ficha' ? sheetSource : { fonte: source, autor: null, em: '' },
      ...(manager ? { manager: manager.resolvedBy === 'ficha' ? sheetSource : headerSource } : {}),
      ...(header?.administrador.cnpj || header?.administrador.nome
        ? { administrator: headerSource }
        : {}),
      ...(header?.custodiante.cnpj || header?.custodiante.nome ? { custodian: headerSource } : {}),
      ...(text(fields.fundTypeCode) || header?.tipo_fundo
        ? { anbimaTypeCode: text(fields.fundTypeCode) ? sheetSource : headerSource }
        : {}),
      ...(Object.values(fees).some((v) => v !== null) ? { fees: sheetSource } : {}),
      ...(bool(fields.listed) !== null ? { listed: sheetSource } : {}),
      ...(text(fields.ticker) ? { ticker: sheetSource } : {}),
      ...(text(fields.condominio) ? { condominium: sheetSource } : {}),
    };

    return {
      cnpj: fund.cnpj,
      name,
      nameSource: source,
      anbimaTypeCode: text(fields.fundTypeCode) ?? header?.tipo_fundo ?? null,
      manager,
      administrator: party(header?.administrador),
      custodian: party(header?.custodiante),
      listed: bool(fields.listed),
      ticker: text(fields.ticker),
      condominium: text(fields.condominio),
      fees,
      labels: fund.nomes_por_fonte.map((n) => ({
        source: n.fonte,
        name: n.nome,
        from: n.desde,
        to: n.ate,
      })),
      validFrom: [...fund.classes.map((c) => c.desde)].sort()[0] ?? header?.data ?? '',
      fieldSources,
      classes,
    };
  });

  return { funds, pendencies };
}
