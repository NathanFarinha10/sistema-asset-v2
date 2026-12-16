import { cnpjDigits } from '@shared/domain/cnpj';

import type { AccountSnapshot } from '../repositories/fundReadRepository';
import type {
  CreateAccountBody,
  UpdateAccountBody,
  UpdateClassBody,
  UpdateFundBody,
} from '../schemas/fundSchemas';
import type { AccountFields, AccountPatch } from '../utils/fundAccount';
import {
  effectiveSheet,
  NO_PERFORMANCE,
  type ClassSheet,
  type ClassSheetPatch,
  type FundSheet,
  type FundSheetPatch,
  type ClassLevel,
  type FundLevel,
  type Performance,
} from '../utils/fundSheet';

/**
 * A ficha e as contas entre o contrato (português, snake_case) e o domínio. Ausente continua
 * ausente; `null` limpa.
 */

type PerformanceBody = NonNullable<UpdateFundBody['ficha']>['taxa_performance'];

const toPerformance = (body: PerformanceBody): Performance | undefined => {
  if (body === undefined) return undefined;
  if (body === null) return { ...NO_PERFORMANCE };
  return {
    fee: body.taxa,
    hurdleKind: body.regua?.forma ?? null,
    hurdleIndex: body.regua?.indice ?? null,
    hurdleValue: body.regua?.valor ?? null,
    period: body.periodicidade,
    method: body.metodo,
    highWaterMark: body.linha_dagua,
  };
};

export function toFundSheetPatch(body: UpdateFundBody['ficha']): FundSheetPatch | undefined {
  if (!body) return undefined;
  const rating = body.agencia_rating;
  return {
    performance: toPerformance(body.taxa_performance),
    maxAdministrationFee: body.taxa_maxima_administracao,
    exitFee: body.taxa_saida,
    anbimaClass: body.classe_anbima,
    targetAudience: body.publico_alvo,
    taxation: body.tributacao,
    ratingAgency:
      rating === undefined
        ? undefined
        : rating === null
          ? { cnpj: null, name: null }
          : { cnpj: rating.cnpj ? cnpjDigits(rating.cnpj) : null, name: rating.nome || null },
    minInitialInvestment: body.minimos?.aplicacao_inicial,
    minMovement: body.minimos?.movimentacao,
    minBalance: body.minimos?.saldo,
    inceptionDate: body.inicio,
    notes: body.observacoes === '' ? null : body.observacoes,
  };
}

export function toClassSheetPatch(body: UpdateClassBody['ficha']): ClassSheetPatch | undefined {
  if (!body) return undefined;
  return {
    performance: toPerformance(body.taxa_performance),
    maxAdministrationFee: body.taxa_maxima_administracao,
    exitFee: body.taxa_saida,
    targetAudience: body.publico_alvo,
    taxation: body.tributacao,
    terms: body.prazos
      ? {
          applicationQuotaDays: body.prazos.aplicacao_cotizacao,
          applicationSettlementDays: body.prazos.aplicacao_liquidacao,
          redemptionQuotaDays: body.prazos.resgate_cotizacao,
          redemptionSettlementDays: body.prazos.resgate_liquidacao,
          termsDayCount: body.prazos.contagem,
        }
      : undefined,
    notes: body.observacoes === '' ? null : body.observacoes,
  };
}

export const presentPerformance = (p: Performance) =>
  p.fee === null
    ? null
    : {
        taxa: p.fee,
        regua: p.hurdleKind
          ? { forma: p.hurdleKind, indice: p.hurdleIndex, valor: p.hurdleValue }
          : null,
        periodicidade: p.period,
        metodo: p.method,
        linha_dagua: p.highWaterMark,
      };

export const presentFundSheet = (s: FundSheet) => ({
  taxa_performance: presentPerformance(s.performance),
  taxa_maxima_administracao: s.maxAdministrationFee,
  taxa_saida: s.exitFee,
  classe_anbima: s.anbimaClass,
  publico_alvo: s.targetAudience,
  tributacao: s.taxation,
  agencia_rating: s.ratingAgency.cnpj
    ? { cnpj: s.ratingAgency.cnpj, nome: s.ratingAgency.name }
    : null,
  minimos: {
    aplicacao_inicial: s.minInitialInvestment,
    movimentacao: s.minMovement,
    saldo: s.minBalance,
  },
  inicio: s.inceptionDate,
  observacoes: s.notes,
});

export const presentClassSheet = (s: ClassSheet) => ({
  taxa_performance: presentPerformance(s.performance),
  taxa_maxima_administracao: s.maxAdministrationFee,
  taxa_saida: s.exitFee,
  publico_alvo: s.targetAudience,
  tributacao: s.taxation,
  prazos: {
    aplicacao_cotizacao: s.terms.applicationQuotaDays,
    aplicacao_liquidacao: s.terms.applicationSettlementDays,
    resgate_cotizacao: s.terms.redemptionQuotaDays,
    resgate_liquidacao: s.terms.redemptionSettlementDays,
    contagem: s.terms.termsDayCount,
  },
  observacoes: s.notes,
});

const ACCOUNT_KEYS: [keyof CreateAccountBody, keyof AccountFields][] = [
  ['classe_id', 'classId'],
  ['rotulo', 'label'],
  ['tipo', 'kind'],
  ['banco_codigo', 'bankCode'],
  ['banco_nome', 'bankName'],
  ['agencia', 'branch'],
  ['conta', 'accountNumber'],
  ['digito', 'accountDigit'],
  ['tipo_de_conta', 'accountType'],
  ['moeda', 'currency'],
  ['identificador', 'identifier'],
  ['principal', 'primary'],
  ['observacoes', 'notes'],
];

export function toAccountPatch(body: UpdateAccountBody): AccountPatch {
  const patch: AccountPatch = {};
  for (const [from, to] of ACCOUNT_KEYS) {
    const value = body[from];
    if (value === undefined) continue;
    Object.assign(patch, { [to]: value === '' ? null : value });
  }
  return patch;
}

export function toAccountFields(body: CreateAccountBody): AccountFields {
  const patch = toAccountPatch(body);
  return {
    classId: patch.classId ?? null,
    label: body.rotulo,
    kind: body.tipo,
    bankCode: patch.bankCode ?? null,
    bankName: patch.bankName ?? null,
    branch: patch.branch ?? null,
    accountNumber: patch.accountNumber ?? null,
    accountDigit: patch.accountDigit ?? null,
    accountType: patch.accountType ?? null,
    currency: patch.currency ?? 'BRL',
    identifier: patch.identifier ?? null,
    primary: patch.primary ?? false,
    notes: patch.notes ?? null,
  };
}

export const presentAccount = (a: AccountSnapshot) => ({
  id: a.id,
  classe_id: a.classId,
  rotulo: a.label,
  tipo: a.kind,
  banco_codigo: a.bankCode,
  banco_nome: a.bankName,
  agencia: a.branch,
  conta: a.accountNumber,
  digito: a.accountDigit,
  tipo_de_conta: a.accountType,
  moeda: a.currency,
  identificador: a.identifier,
  principal: a.primary,
  observacoes: a.notes,
  vigente_desde: a.validFrom.toISOString().slice(0, 10),
});

const termsOut = (t: ClassSheet['terms']) => ({
  aplicacao_cotizacao: t.applicationQuotaDays,
  aplicacao_liquidacao: t.applicationSettlementDays,
  resgate_cotizacao: t.redemptionQuotaDays,
  resgate_liquidacao: t.redemptionSettlementDays,
  contagem: t.termsDayCount,
});

/**
 * A ficha que vale para a subclasse (pacote pagina-fundo, regra 4): cada campo com o valor e de
 * onde veio (`subclasse` ou `fundo`). A tela da Operação só lê.
 */
export function presentEffectiveSheet(fund: FundLevel, klass: ClassLevel) {
  const e = effectiveSheet(fund, klass);
  const out = <T>(v: { value: T; origin: string }) => ({ valor: v.value, origem: v.origin });
  return {
    taxa_gestao: out(e.managementFee),
    taxa_administracao: out(e.administrationFee),
    taxa_custodia: out(e.custodyFee),
    taxa_maxima_administracao: out(e.maxAdministrationFee),
    taxa_saida: out(e.exitFee),
    publico_alvo: out(e.targetAudience),
    tributacao: out(e.taxation),
    taxa_performance: {
      valor: presentPerformance(e.performance.value),
      origem: e.performance.origin,
    },
    prazos: { valor: termsOut(e.terms.value), origem: e.terms.origin },
    observacoes: out(e.notes),
  };
}
