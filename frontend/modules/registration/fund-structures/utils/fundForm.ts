import type { FundDetail, FundDraft, FundForm, FundFormData } from '../schemas/fund.schemas';
import type { FundPayload, ProviderPayload } from '../services/fund.service';
import { isListedVenue, PROVIDERS } from '../types/fund.types';

/**
 * O formulário do fundo: como a ficha vira campos de texto e como os campos viram o corpo da
 * API. Na edição só vai o que mudou (merge parcial: ausente não muda; `null` limpa).
 */

const text = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));
const party = (value: FundDetail['gestora']) => ({
  cnpj: value?.cnpj ?? '',
  nome: value?.nome ?? '',
});

export function toFundForm(fund?: FundDetail): FundForm {
  return {
    cnpj: fund?.cnpj ?? '',
    nome: fund?.nome ?? '',
    tipo_anbima: fund?.tipo_anbima ?? '',
    condominio: fund?.condominio ?? '',
    listagem: fund?.listagem ?? '',
    gestor_usuario_id: fund?.gestor_usuario?.id ?? '',
    ticker: fund?.ticker ?? '',
    gestora: party(fund?.gestora ?? null),
    administrador: party(fund?.administrador ?? null),
    custodiante: party(fund?.custodiante ?? null),
    auditor: party(fund?.auditor ?? null),
    escriturador: party(fund?.escriturador ?? null),
    distribuidor: party(fund?.distribuidor ?? null),
    taxa_gestao: text(fund?.taxas.gestao ?? null),
    taxa_administracao: text(fund?.taxas.administracao ?? null),
    taxa_custodia: text(fund?.taxas.custodia ?? null),
    aplicacao_cotizacao: text(fund?.prazos.aplicacao_cotizacao ?? null),
    aplicacao_liquidacao: text(fund?.prazos.aplicacao_liquidacao ?? null),
    resgate_cotizacao: text(fund?.prazos.resgate_cotizacao ?? null),
    resgate_liquidacao: text(fund?.prazos.resgate_liquidacao ?? null),
    contagem: fund?.prazos.contagem ?? '',
  };
}

/**
 * O formulário do Novo fundo a partir do rascunho de um fundo em estruturação: nome, taxa de
 * gestão e prestadores; o resto (e o CNPJ) fica em branco para quem cadastra.
 */
export function draftToFundForm(draft: FundDraft): FundForm {
  const empty = toFundForm();
  const provider = (p: FundDraft['prestadores']['administrador']) =>
    p ? { cnpj: p.cnpj ?? '', nome: p.nome ?? '' } : { cnpj: '', nome: '' };
  return {
    ...empty,
    nome: draft.nome,
    taxa_gestao: text(draft.taxa_gestao),
    administrador: provider(draft.prestadores.administrador),
    custodiante: provider(draft.prestadores.custodiante),
    auditor: provider(draft.prestadores.auditor),
    escriturador: provider(draft.prestadores.escriturador),
    distribuidor: provider(draft.prestadores.distribuidor),
  };
}

const number = (value: string): number | null => (value === '' ? null : Number(value));
const provider = (value: { cnpj: string; nome: string }): ProviderPayload =>
  value.cnpj === '' && value.nome === ''
    ? null
    : { cnpj: value.cnpj || null, nome: value.nome || null };
const sameProvider = (a: ProviderPayload, b: FundDetail['gestora']) =>
  (a?.cnpj ?? null) === (b?.cnpj ?? null) && (a?.nome ?? null) === (b?.nome ?? null);

/** Tira de um objeto as chaves cujo valor não mudou; devolve `undefined` se nada mudou. */
function changedOnly<T extends Record<string, unknown>>(
  next: T,
  before: T
): Partial<T> | undefined {
  const entries = Object.entries(next).filter(([key, value]) => value !== before[key]);
  return entries.length > 0 ? (Object.fromEntries(entries) as Partial<T>) : undefined;
}

/**
 * O corpo da API a partir do formulário. Sem `fund`, é um fundo novo e vai tudo o que foi
 * preenchido; com `fund`, vai só a diferença.
 */
export function toFundPayload(data: FundFormData, fund?: FundDetail): FundPayload {
  const next = {
    // O nome do fundo é sempre em maiúsculas (pedido de 27/11/2026).
    nome: data.nome.toUpperCase(),
    tipo_anbima: data.tipo_anbima || null,
    condominio: data.condominio || null,
    listagem: data.listagem || null,
    // O gestor é um usuário do sistema; vazio = nenhum.
    gestor_usuario_id: data.gestor_usuario_id || null,
    ticker: isListedVenue(data.listagem) ? data.ticker.toUpperCase() || null : null,
  };
  const fees = {
    gestao: number(data.taxa_gestao),
    administracao: number(data.taxa_administracao),
    custodia: number(data.taxa_custodia),
  };
  const terms = {
    aplicacao_cotizacao: number(data.aplicacao_cotizacao),
    aplicacao_liquidacao: number(data.aplicacao_liquidacao),
    resgate_cotizacao: number(data.resgate_cotizacao),
    resgate_liquidacao: number(data.resgate_liquidacao),
    contagem: data.contagem || null,
  };
  const payload: FundPayload = {};
  const before = fund
    ? {
        nome: fund.nome,
        tipo_anbima: fund.tipo_anbima,
        condominio: fund.condominio,
        listagem: fund.listagem,
        gestor_usuario_id: fund.gestor_usuario?.id ?? null,
        ticker: fund.ticker,
      }
    : {
        nome: '',
        tipo_anbima: null,
        condominio: null,
        listagem: null,
        gestor_usuario_id: null,
        ticker: null,
      };
  Object.assign(payload, changedOnly(next, before));
  for (const { key } of PROVIDERS) {
    const value = provider(data[key]);
    if (!sameProvider(value, fund?.[key] ?? null)) payload[key] = value;
  }
  const noFees = { gestao: null, administracao: null, custodia: null };
  const changedFees = changedOnly(fees, fund?.taxas ?? noFees);
  if (changedFees) payload.taxas = changedFees;
  const noTerms = {
    aplicacao_cotizacao: null,
    aplicacao_liquidacao: null,
    resgate_cotizacao: null,
    resgate_liquidacao: null,
    contagem: null,
  };
  const changedTerms = changedOnly(terms, fund?.prazos ?? noTerms);
  if (changedTerms) payload.prazos = changedTerms;
  return payload;
}
