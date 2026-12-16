import { z } from 'zod';

import { CATEGORY_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { EMPTY_VALUE, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  annulBodySchema,
  manualBodySchema,
  type AnnulBody,
  type ManualBody,
  type ManualPrice,
  type PriceAsset,
  type PricePolicy,
  type PricePortfolio,
  type PriceTotals,
} from '../schemas/prices.schemas';

export const APPROVALS_ROUTE = '/atividades/aprovacoes';
export const INSTRUMENTS_ROUTE = '/cadastro/instrumentos';

/* ------------------------------------------------------------------ URL */

export const FILTERS = ['todos', 'sem_preco', 'antigos', 'fora_do_padrao', 'manuais'] as const;
export type PriceFilter = (typeof FILTERS)[number];

export const FILTER_LABELS: Record<PriceFilter, string> = {
  todos: 'Todos',
  sem_preco: 'Sem preço',
  antigos: 'Antigos',
  fora_do_padrao: 'Fora do padrão',
  manuais: 'Manuais',
};

const filterSchema = z.enum(FILTERS);

/** Lê o filtro da URL; valor ausente ou desconhecido cai em "todos". */
export function parseFilter(raw: string | null): PriceFilter {
  const parsed = filterSchema.safeParse(raw);
  return parsed.success ? parsed.data : 'todos';
}

/** Aplica mudanças a uma query: valor vazio ou nulo remove o parâmetro. Devolve o texto. */
export function updateQuery(search: string, change: Record<string, string | null>): string {
  const next = new URLSearchParams(search);
  for (const [key, value] of Object.entries(change)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next.toString();
}

/** Endereço da página com a query alterada. */
export function hrefWith(
  pathname: string,
  search: string,
  change: Record<string, string | null>
): string {
  const text = updateQuery(search, change);
  return text ? `${pathname}?${text}` : pathname;
}

/** Chave da visão geral: leva a versão (escrever recarrega) e a data da faixa. */
export function overviewKey(version: number, asOf: string | null): string {
  return `${version}#${asOf ?? ''}`;
}

/** A data da faixa dentro da chave da visão geral; vazio vira nulo. */
export function parseOverviewKey(key: string): string | null {
  const [, asOf = ''] = key.split('#');
  return asOf || null;
}

/** Chave do detalhe: o ativo, a versão e a data da faixa. */
export function detailKey(id: string, version: number, asOf: string | null): string {
  return `ativo:${id}#${version}#${asOf ?? ''}`;
}

/** O ativo e a data dentro da chave do detalhe; qualquer outra forma vira texto vazio. */
export function parseDetailKey(key: string): { id: string; asOf: string | null } {
  if (!key.startsWith('ativo:')) return { id: '', asOf: null };
  const [id = '', , asOf = ''] = key.slice('ativo:'.length).split('#');
  return { id, asOf: asOf || null };
}

/* ---------------------------------------------------------------- rótulos */

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
  manual: 'Manual aprovado',
};

/** A fonte como a pessoa lê; código desconhecido volta como veio. */
export function sourceLabel(source: string | null): string {
  if (!source) return EMPTY_VALUE;
  return lookup(SOURCE_LABELS, source) ?? source;
}

/** Busca só nas chaves próprias do mapa: "constructor" não é um rótulo. */
function lookup(map: Record<string, string>, key: string): string | undefined {
  return Object.keys(map).includes(key) ? map[key] : undefined;
}

/** A ordem das fontes: "Manual aprovado › XML do administrador › Memória de cálculo". */
export function precedenceLabel(sources: string[]): string {
  return sources.map(sourceLabel).join(' › ');
}

export type MarkTone = 'alert' | 'accent' | 'muted';

const MARK_LABELS: Record<string, string> = {
  sem_preco: 'Sem preço',
  antigo: 'Antigo',
  fora_do_padrao: 'Fora do padrão',
  manual: 'Manual',
};

/** O nome da marca; código desconhecido volta como veio. */
export function markLabel(mark: string): string {
  return lookup(MARK_LABELS, mark) ?? mark;
}

/** Sem preço, antigo e fora do padrão são terracota; manual é acento; o resto é neutro. */
export function markTone(mark: string): MarkTone {
  if (mark === 'manual') return 'accent';
  if (lookup(MARK_LABELS, mark) !== undefined) return 'alert';
  return 'muted';
}

/** "cota_fundo" vira "Cota fundo"; vazio vira o traço. */
/** O nome da categoria como o cadastro de instrumentos a chama. */
export function categoryLabel(category: string | null): string {
  if (!category) return EMPTY_VALUE;
  return vocabularyLabel(CATEGORY_LABELS, category);
}

/** "Fundo › Subclasse"; a observação manual não tem fundo. */
export function classLabel(fund: string | null, className: string | null): string {
  return [fund, className].filter((part): part is string => Boolean(part)).join(' › ');
}

/** O fundo e a subclasse de uma observação; sem fundo, é o preço manual aprovado. */
export function observationScope(fund: string | null, className: string | null): string {
  return classLabel(fund, className) || 'Manual aprovado';
}

/* ----------------------------------------------------------------- números */

/** Preço com 2 a 6 casas: "43,70", "0,012345". */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
}

/** Percentual que já vem em pontos, com sinal: "+1,20%", "-0,79%". Sem cor: o sinal basta. */
export function formatPoints(value: number | null | undefined, fractionDigits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  const text = `${formatNumber(value, fractionDigits)}%`;
  return value > 0 ? `+${text}` : text;
}

/** A diferença, em pontos percentuais, do preço digitado contra o vigente; sem base, nulo. */
export function differencePoints(typed: number | null, current: number | null): number | null {
  if (typed === null || current === null || !Number.isFinite(typed)) return null;
  if (!Number.isFinite(current) || current <= 0) return null;
  return (typed / current - 1) * 100;
}

/**
 * Lê um número digitado: "1.234,56" (brasileiro) ou "1234.56" (ponto decimal). Texto vazio,
 * negativo ou que não é número vira nulo.
 */
export function parseDecimal(text: string): number | null {
  const clean = text.replace(/R\$|\s/g, '');
  if (clean === '') return null;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Data e hora de um instante ISO, no fuso de São Paulo. */
export function formatInstant(iso: string | null): string {
  if (!iso) return EMPTY_VALUE;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** AAAA-MM-DD do dia local de uma data. */
export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** A data inicial do pedido: a da faixa, ou hoje quando não há faixa ou ela é futura. */
export function defaultPriceDate(asOf: string | null, today: string): string {
  return asOf && asOf <= today ? asOf : today;
}

/* ------------------------------------------------------------------ lista */

/** A marca da lista que cada filtro mostra; "todos" não filtra. */
const MARK_BY_FILTER: Record<Exclude<PriceFilter, 'todos'>, string> = {
  sem_preco: 'sem_preco',
  antigos: 'antigo',
  fora_do_padrao: 'fora_do_padrao',
  manuais: 'manual',
};

/** Os ativos de um filtro, na ordem da API. */
export function filterAssets(assets: PriceAsset[], filter: PriceFilter): PriceAsset[] {
  if (filter === 'todos') return assets;
  const mark = MARK_BY_FILTER[filter];
  return assets.filter((asset) => asset.marcas.includes(mark));
}

/** A contagem de cada filtro vem pronta nos totais da API; a tela não conta. */
export function filterCount(totals: PriceTotals, filter: PriceFilter): number {
  const byFilter: Record<PriceFilter, number> = {
    todos: totals.ativos,
    sem_preco: totals.sem_preco,
    antigos: totals.antigos,
    fora_do_padrao: totals.fora_do_padrao,
    manuais: totals.manuais,
  };
  return byFilter[filter];
}

/** O texto de ajuda das carteiras: uma linha "fundo › subclasse: valor" por carteira. */
export function portfoliosTitle(portfolios: PricePortfolio[]): string {
  return portfolios
    .map((item) => `${classLabel(item.fundo, item.classe)}: ${formatCurrency(item.valor)}`)
    .join('\n');
}

/** O preço vigente do ativo, em uma frase, para quem vai informar outro. */
export function currentPriceText(asset: Pick<PriceAsset, 'preco' | 'fonte' | 'data'>): string {
  if (asset.preco === null) return 'Este ativo está sem preço hoje.';
  const source = sourceLabel(asset.fonte);
  return `Preço vigente: ${formatPrice(asset.preco)}, ${source}, em ${formatDate(asset.data)}.`;
}

export function hasMark(asset: Pick<PriceAsset, 'marcas'>, mark: string): boolean {
  return asset.marcas.includes(mark);
}

/** O contexto da página; os números da política vêm da API, nunca fixos na tela. */
export function policyText(policy: PricePolicy, date: string, wallets: number): string {
  return [
    `Cada ativo usa o preço da primeira fonte que tiver, nesta ordem: ${precedenceLabel(policy.precedencia)}.`,
    `No fundo da casa a ordem é ${precedenceLabel(policy.precedencia_fundo_da_casa)}.`,
    `O preço é antigo quando passa de ${formatNumber(policy.antigo_apos_dias)} dias corridos e fica fora do padrão quando varia mais de ${formatNumber(policy.variacao_limite_pct, 1)}% contra o anterior: é uma marca, não bloqueia.`,
    'O preço manual vence as fontes no dia, vale para o ativo em todo fundo e só passa a valer com a aprovação de outra pessoa.',
    'A carteira do administrador não é reescrita.',
    `Posição de ${formatDate(date)}, ${formatNumber(wallets)} carteiras, versão ${policy.versao_da_politica} da política.`,
  ].join(' ');
}

export const MANUAL_MODAL_INTRO =
  'O preço manual vence as fontes no dia, mas só vale depois que outra pessoa o aprova em Atividades › Aprovações. Ele não se apaga: para corrigir, anule e informe outro.';

export const ANNUL_MODAL_INTRO =
  'Anular é um pedido: outra pessoa aprova em Atividades › Aprovações, e quem pede não aprova. O preço continua no histórico, marcado como anulado.';

export const TABLE_HINT =
  'Clique num ativo para ver as observações da janela e os preços manuais. Passe o mouse sobre o número de carteiras para ver quais são.';

/** O texto do estado vazio: nenhuma carteira até a data. */
export function emptyListText(date: string): string {
  return `Não há carteira do administrador até ${formatDate(date)}, então não há ativo para mostrar. Mude a data da faixa ou envie o arquivo em Backoffice › Ingestão.`;
}

/** Aviso das linhas de carteira que não casaram com um ativo do cadastro. */
export function uncatalogedText(quantity: number, value: number): string {
  const lines = quantity === 1 ? 'linha sem ativo do cadastro' : 'linhas sem ativo do cadastro';
  const stay = quantity === 1 ? 'fica' : 'ficam';
  const match = quantity === 1 ? 'case-a' : 'case-as';
  return `${formatNumber(quantity)} ${lines}, somando ${formatCurrency(value)}, ${stay} fora: ${match} em`;
}

/** Aviso dos pedidos de preço que aguardam aprovação. */
export function pendingRequestsText(count: number): string {
  return count === 1
    ? '1 pedido de preço aguarda a aprovação de outra pessoa.'
    : `${formatNumber(count)} pedidos de preço aguardam a aprovação de outra pessoa.`;
}

/* ----------------------------------------------------------- preço manual */

export type ManualState = 'annulled' | 'annul_pending' | 'valid';

export function manualState(
  price: Pick<ManualPrice, 'anulado_em' | 'pedido_de_anulacao_id'>
): ManualState {
  if (price.anulado_em !== null) return 'annulled';
  if (price.pedido_de_anulacao_id !== null) return 'annul_pending';
  return 'valid';
}

/** Anular só para quem escreve, no preço vigente e sem pedido de anulação aberto. */
export function canAnnulManual(
  price: Pick<ManualPrice, 'anulado_em' | 'pedido_de_anulacao_id'>,
  canWrite: boolean
): boolean {
  return canWrite && manualState(price) === 'valid';
}

/** Quem pediu e quem aprovou, como a pessoa lê. */
export function manualOriginLabel(price: Pick<ManualPrice, 'pedido_por' | 'aprovado_por'>): string {
  const by = price.pedido_por ? `Pedido por ${price.pedido_por}` : 'Pedido';
  return price.aprovado_por ? `${by}, aprovado por ${price.aprovado_por}` : by;
}

/* ------------------------------------------------------------- formulário */

export interface ManualPriceForm {
  instrumentId: string;
  date: string;
  price: string;
  reason: string;
}

export function emptyManualForm(instrumentId: string, date: string): ManualPriceForm {
  return { instrumentId, date, price: '', reason: '' };
}

export type ManualBuild = { ok: true; body: ManualBody } | { ok: false; message: string };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (message: string): ManualBuild => ({ ok: false, message });

/** Monta o corpo de `POST /manual`; devolve a mensagem do primeiro problema. */
export function buildManualBody(form: ManualPriceForm, today: string): ManualBuild {
  if (!form.instrumentId) return fail('Escolha o ativo.');
  if (!ISO_DATE.test(form.date)) return fail('Informe a data do preço.');
  if (form.date > today) return fail('A data do preço não pode ser futura.');
  const price = parseDecimal(form.price);
  if (price === null) return fail('Informe o preço só com números, como 1.234,56.');
  const parsed = manualBodySchema.safeParse({
    instrumento_id: form.instrumentId,
    data: form.date,
    preco: price,
    motivo: form.reason,
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Confira os campos.');
  return { ok: true, body: parsed.data };
}

export type AnnulBuild = { ok: true; body: AnnulBody } | { ok: false; message: string };

/** Monta o corpo de `POST /manual/:id/annul`. */
export function buildAnnulBody(reason: string): AnnulBuild {
  const parsed = annulBodySchema.safeParse({ motivo: reason });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Confira o motivo.' };
  }
  return { ok: true, body: parsed.data };
}
