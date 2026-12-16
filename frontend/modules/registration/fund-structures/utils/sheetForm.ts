import type {
  AccountView,
  ClassSheetView,
  FundSheetView,
  PerformanceView,
} from '@/shared/config/fundSheet';

import type {
  AccountPayload,
  ClassSheetPayload,
  FundSheetPayload,
  PerformancePayload,
} from '../services/fund.service';

/**
 * Os formulários da ficha completa, da ficha da subclasse e da conta: como a ficha vira campos de
 * texto e os campos viram o corpo da API. Só vai o que mudou (merge parcial). A taxa de
 * performance vai inteira, porque vale em bloco. Puro.
 */

const text = (value: number | null | undefined) =>
  value === null || value === undefined ? '' : String(value).replace('.', ',');

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Número digitado à brasileira ou com ponto: "1.000,50" e "1000.5" valem o mesmo; vazio = nulo.
 * Com vírgula, o ponto é separador de milhar.
 */
function decimal(value: string, name: string): Parsed<number | null> {
  const raw = value.trim();
  const clean = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  if (clean === '') return { ok: true, value: null };
  const n = Number(clean);
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: `${name}: informe um número.` };
  return { ok: true, value: n };
}

function days(value: string, name: string): Parsed<number | null> {
  if (value.trim() === '') return { ok: true, value: null };
  if (!/^\d{1,4}$/.test(value.trim())) {
    return { ok: false, error: `${name}: o prazo é um número inteiro de dias.` };
  }
  return { ok: true, value: Number(value.trim()) };
}

const textOrNull = (value: string) => (value.trim() === '' ? null : value.trim());

/* ------------------------------------ performance ------------------------------------ */

export interface PerformanceForm {
  taxa: string;
  forma: string;
  indice: string;
  valor: string;
  periodicidade: string;
  metodo: string;
  linha_dagua: string;
}

export const toPerformanceForm = (p: PerformanceView): PerformanceForm => ({
  taxa: text(p?.taxa),
  forma: p?.regua?.forma ?? '',
  indice: p?.regua?.indice ?? '',
  valor: text(p?.regua?.valor),
  periodicidade: p?.periodicidade ?? '',
  metodo: p?.metodo ?? '',
  linha_dagua:
    p?.linha_dagua === null || p?.linha_dagua === undefined ? '' : p.linha_dagua ? 'sim' : 'nao',
});

function toPerformancePayload(form: PerformanceForm): Parsed<PerformancePayload> {
  const fee = decimal(form.taxa, 'Taxa de performance');
  if (!fee.ok) return fee;
  const value = decimal(form.valor, 'Régua');
  if (!value.ok) return value;
  if (fee.value === null) {
    const rest = [
      form.forma,
      form.indice,
      form.valor,
      form.periodicidade,
      form.metodo,
      form.linha_dagua,
    ];
    return rest.some((v) => v.trim() !== '')
      ? { ok: false, error: 'Informe a taxa de performance, ou deixe a régua em branco.' }
      : { ok: true, value: null };
  }
  return {
    ok: true,
    value: {
      taxa: fee.value,
      regua:
        form.forma && form.indice
          ? { forma: form.forma, indice: form.indice.trim().toUpperCase(), valor: value.value }
          : null,
      periodicidade: form.periodicidade || null,
      metodo: form.metodo || null,
      linha_dagua: form.linha_dagua === '' ? null : form.linha_dagua === 'sim',
    },
  };
}

const samePerformance = (a: PerformancePayload, b: PerformanceView) =>
  JSON.stringify(a) ===
  JSON.stringify(
    b
      ? {
          taxa: b.taxa,
          regua: b.regua
            ? { forma: b.regua.forma, indice: b.regua.indice, valor: b.regua.valor }
            : null,
          periodicidade: b.periodicidade,
          metodo: b.metodo,
          linha_dagua: b.linha_dagua,
        }
      : null
  );

/* ------------------------------------ fundo ------------------------------------ */

export interface FundSheetForm {
  performance: PerformanceForm;
  taxa_maxima_administracao: string;
  taxa_saida: string;
  classe_anbima: string;
  publico_alvo: string;
  tributacao: string;
  rating_cnpj: string;
  rating_nome: string;
  aplicacao_inicial: string;
  movimentacao: string;
  saldo: string;
  inicio: string;
  observacoes: string;
}

export const toFundSheetForm = (s: FundSheetView): FundSheetForm => ({
  performance: toPerformanceForm(s.taxa_performance),
  taxa_maxima_administracao: text(s.taxa_maxima_administracao),
  taxa_saida: text(s.taxa_saida),
  classe_anbima: s.classe_anbima ?? '',
  publico_alvo: s.publico_alvo ?? '',
  tributacao: s.tributacao ?? '',
  rating_cnpj: s.agencia_rating?.cnpj ?? '',
  rating_nome: s.agencia_rating?.nome ?? '',
  aplicacao_inicial: text(s.minimos.aplicacao_inicial),
  movimentacao: text(s.minimos.movimentacao),
  saldo: text(s.minimos.saldo),
  inicio: s.inicio ?? '',
  observacoes: s.observacoes ?? '',
});

/** O corpo da ficha do fundo: só o que mudou; vazio quando nada mudou. */
export function toFundSheetPayload(
  form: FundSheetForm,
  current: FundSheetView
): Parsed<FundSheetPayload> {
  const payload: FundSheetPayload = {};
  const performance = toPerformancePayload(form.performance);
  if (!performance.ok) return performance;
  if (!samePerformance(performance.value, current.taxa_performance)) {
    payload.taxa_performance = performance.value;
  }
  for (const [key, name] of [
    ['taxa_maxima_administracao', 'Taxa máxima de administração'],
    ['taxa_saida', 'Taxa de saída'],
  ] as const) {
    const n = decimal(form[key], name);
    if (!n.ok) return n;
    if (n.value !== current[key]) payload[key] = n.value;
  }
  for (const key of ['classe_anbima', 'publico_alvo', 'tributacao'] as const) {
    const value = form[key] || null;
    if (value !== current[key]) payload[key] = value;
  }
  const rating = {
    cnpj: form.rating_cnpj.replace(/\D/g, '') || null,
    nome: textOrNull(form.rating_nome),
  };
  if (
    rating.cnpj !== (current.agencia_rating?.cnpj ?? null) ||
    rating.nome !== (current.agencia_rating?.nome ?? null)
  ) {
    payload.agencia_rating = rating.cnpj || rating.nome ? rating : null;
  }
  const minimos: NonNullable<FundSheetPayload['minimos']> = {};
  for (const [key, name] of [
    ['aplicacao_inicial', 'Aplicação inicial mínima'],
    ['movimentacao', 'Movimentação mínima'],
    ['saldo', 'Saldo mínimo'],
  ] as const) {
    const n = decimal(form[key], name);
    if (!n.ok) return n;
    if (n.value !== current.minimos[key]) minimos[key] = n.value;
  }
  if (Object.keys(minimos).length > 0) payload.minimos = minimos;
  const inicio = form.inicio || null;
  if (inicio !== current.inicio) payload.inicio = inicio;
  const notes = textOrNull(form.observacoes);
  if (notes !== current.observacoes) payload.observacoes = notes;
  return { ok: true, value: payload };
}

/* ------------------------------------ subclasse ------------------------------------ */

export interface ClassSheetForm {
  performance: PerformanceForm;
  taxa_maxima_administracao: string;
  taxa_saida: string;
  publico_alvo: string;
  tributacao: string;
  aplicacao_cotizacao: string;
  aplicacao_liquidacao: string;
  resgate_cotizacao: string;
  resgate_liquidacao: string;
  contagem: string;
  observacoes: string;
}

export const toClassSheetForm = (s: ClassSheetView): ClassSheetForm => ({
  performance: toPerformanceForm(s.taxa_performance),
  taxa_maxima_administracao: text(s.taxa_maxima_administracao),
  taxa_saida: text(s.taxa_saida),
  publico_alvo: s.publico_alvo ?? '',
  tributacao: s.tributacao ?? '',
  aplicacao_cotizacao: text(s.prazos.aplicacao_cotizacao),
  aplicacao_liquidacao: text(s.prazos.aplicacao_liquidacao),
  resgate_cotizacao: text(s.prazos.resgate_cotizacao),
  resgate_liquidacao: text(s.prazos.resgate_liquidacao),
  contagem: s.prazos.contagem ?? '',
  observacoes: s.observacoes ?? '',
});

/** O corpo da ficha da subclasse: só o que mudou; vazio = vale o do fundo. */
export function toClassSheetPayload(
  form: ClassSheetForm,
  current: ClassSheetView
): Parsed<ClassSheetPayload> {
  const payload: ClassSheetPayload = {};
  const performance = toPerformancePayload(form.performance);
  if (!performance.ok) return performance;
  if (!samePerformance(performance.value, current.taxa_performance)) {
    payload.taxa_performance = performance.value;
  }
  for (const [key, name] of [
    ['taxa_maxima_administracao', 'Taxa máxima de administração'],
    ['taxa_saida', 'Taxa de saída'],
  ] as const) {
    const n = decimal(form[key], name);
    if (!n.ok) return n;
    if (n.value !== current[key]) payload[key] = n.value;
  }
  for (const key of ['publico_alvo', 'tributacao'] as const) {
    const value = form[key] || null;
    if (value !== current[key]) payload[key] = value;
  }
  const prazos: NonNullable<ClassSheetPayload['prazos']> = {};
  for (const [key, name] of [
    ['aplicacao_cotizacao', 'Aplicação: cotização'],
    ['aplicacao_liquidacao', 'Aplicação: liquidação'],
    ['resgate_cotizacao', 'Resgate: cotização'],
    ['resgate_liquidacao', 'Resgate: liquidação'],
  ] as const) {
    const n = days(form[key], name);
    if (!n.ok) return n;
    if (n.value !== current.prazos[key]) prazos[key] = n.value;
  }
  const count = form.contagem || null;
  if (count !== current.prazos.contagem) prazos.contagem = count;
  if (Object.keys(prazos).length > 0) payload.prazos = prazos;
  const notes = textOrNull(form.observacoes);
  if (notes !== current.observacoes) payload.observacoes = notes;
  return { ok: true, value: payload };
}

/* ------------------------------------ conta ------------------------------------ */

export interface AccountForm {
  rotulo: string;
  tipo: string;
  classe_id: string;
  banco_codigo: string;
  banco_nome: string;
  agencia: string;
  conta: string;
  digito: string;
  tipo_de_conta: string;
  moeda: string;
  identificador: string;
  principal: boolean;
  observacoes: string;
}

export const toAccountForm = (a?: AccountView): AccountForm => ({
  rotulo: a?.rotulo ?? '',
  tipo: a?.tipo ?? 'bancaria',
  classe_id: a?.classe_id ?? '',
  banco_codigo: a?.banco_codigo ?? '',
  banco_nome: a?.banco_nome ?? '',
  agencia: a?.agencia ?? '',
  conta: a?.conta ?? '',
  digito: a?.digito ?? '',
  tipo_de_conta: a?.tipo_de_conta ?? '',
  moeda: a?.moeda ?? 'BRL',
  identificador: a?.identificador ?? '',
  principal: a?.principal ?? false,
  observacoes: a?.observacoes ?? '',
});

/** O corpo da conta: na nova, tudo o que foi preenchido; na edição, só o que mudou. */
export function toAccountPayload(form: AccountForm, current?: AccountView): Parsed<AccountPayload> {
  if (form.rotulo.trim().length < 2)
    return { ok: false, error: 'Dê um rótulo à conta (a finalidade).' };
  if (form.banco_codigo && !/^\d{3}$/.test(form.banco_codigo.trim())) {
    return { ok: false, error: 'O código do banco (COMPE) tem 3 dígitos.' };
  }
  const next: Required<AccountPayload> = {
    classe_id: form.classe_id || null,
    rotulo: form.rotulo.trim(),
    tipo: form.tipo,
    banco_codigo: textOrNull(form.banco_codigo),
    banco_nome: textOrNull(form.banco_nome),
    agencia: textOrNull(form.agencia),
    conta: textOrNull(form.conta),
    digito: textOrNull(form.digito),
    tipo_de_conta: form.tipo_de_conta || null,
    moeda: form.moeda.trim().toUpperCase() || 'BRL',
    identificador: textOrNull(form.identificador),
    principal: form.principal,
    observacoes: textOrNull(form.observacoes),
  };
  if (!current) return { ok: true, value: next };
  const payload: AccountPayload = {};
  for (const key of Object.keys(next) as (keyof AccountPayload)[]) {
    if (next[key] !== current[key]) Object.assign(payload, { [key]: next[key] });
  }
  return { ok: true, value: payload };
}
