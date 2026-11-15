import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { EMPTY_VALUE, formatNumber } from '@/shared/utils/format';

import {
  cancelFormSchema,
  endProfileFormSchema,
  policyBodySchema,
  profileBodySchema,
  redemptionBodySchema,
  type AssetByTerm,
  type Coverage,
  type CurveStep,
  type FundRow,
  type PolicyBody,
  type ProfileBody,
  type Redemption,
  type RedemptionBody,
} from '../schemas/liquidity.schemas';

export const ROUTE = '/operacao/controle/liquidez';

/** A página do cadastro onde os prazos e o condomínio do fundo se preenchem. */
export const REGISTRATION_FUNDS_ROUTE = '/cadastro/fundos';

/** A fila de resgates programados mora no Passivo (Operação › Backoffice). */
export const REDEMPTION_QUEUE_ROUTE = '/operacao/backoffice/passivo?aba=fila';

/** A página do Passivo, onde os cotistas se lançam. */
export const LIABILITIES_ROUTE = '/operacao/backoffice/passivo';

export type Tab = 'fundos' | 'perfis';
export const TABS: Tab[] = ['fundos', 'perfis'];

export const TAB_LABELS: Record<Tab, string> = {
  fundos: 'Fundos',
  perfis: 'Perfis',
};

/** Lê a aba da URL; valor desconhecido (inclusive o antigo "resgates") cai em "fundos". */
export function parseTab(raw: string | null): Tab {
  return TABS.find((tab) => tab === raw) ?? 'fundos';
}

/** O link para a fila de resgates de um fundo, no Passivo. */
export function redemptionQueueHref(fundId: string): string {
  return `${REDEMPTION_QUEUE_ROUTE}&fundo=${encodeURIComponent(fundId)}`;
}

const DEFINED_BY_LABELS: Record<string, string> = {
  stress: 'o stress',
  fila: 'a fila',
  maior_cotista: 'o maior cotista',
};

/** Quem define o exigido, como a pessoa lê; execução antiga (sem o campo) não tem texto. */
export function definedByLabel(definedBy: string | null | undefined): string | null {
  if (!definedBy) return null;
  const label = DEFINED_BY_LABELS[definedBy];
  return label ? `o exigido é ${label}` : null;
}

const SEAL_BY_NAME: Record<string, DataStatus> = {
  oficial: 'official',
  gerencial: 'managerial',
  estimado: 'estimated',
  manual: 'manual',
  quebra: 'break',
};

/** Selo do catálogo de métricas (texto da API) para o selo da tela; desconhecido vira nulo. */
export function sealFor(name: string): DataStatus | null {
  return SEAL_BY_NAME[name.trim().toLowerCase()] ?? null;
}

/** Percentual que a API já manda em % (20 = 20%), com 1 casa: "20,0%". */
export function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return `${formatNumber(value, 1)}%`;
}

/** Razão de cobertura com 2 casas: "1,25×". */
export function formatRatio(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return `${formatNumber(value, 2)}×`;
}

/** O degrau em dias como a pessoa lê: 0 vira "D0"; 30 vira "D+30". */
export function stepLabel(days: number): string {
  return days === 0 ? 'D0' : `D+${days}`;
}

/** O dia em que o ativo vira caixa; sem dia, é ilíquido no horizonte. */
export function termLabel(day: number | null | undefined): string {
  return day === null || day === undefined ? 'ilíquido' : stepLabel(day);
}

/** O degrau da curva num dia; nulo quando a execução não o trouxe. */
export function stepAt(steps: CurveStep[], days: number): CurveStep | null {
  return steps.find((step) => step.dias === days) ?? null;
}

/** O dia de liquidez total, como a pessoa lê. */
export function fullLiquidityText(totalOn: number | null | undefined): string {
  return totalOn === null || totalOn === undefined
    ? 'não chega a 100%'
    : `${stepLabel(totalOn)} (${totalOn} dias)`;
}

export type ChipTone = 'neutral' | 'alert' | 'soft' | 'muted';

export interface Chip {
  tone: ChipTone;
  label: string;
}

/** A cobertura de resgate como chip: não cobrir é terracota; cadastro incompleto, terracota suave. */
export function coverageChip(coverage: Coverage | null | undefined): Chip {
  if (!coverage) return { tone: 'muted', label: 'sem avaliação' };
  switch (coverage.situacao) {
    case 'avaliada':
      if (coverage.cobre === true) return { tone: 'neutral', label: 'cobre' };
      if (coverage.cobre === false) return { tone: 'alert', label: 'não cobre' };
      return { tone: 'muted', label: 'avaliada' };
    case 'nao_se_aplica':
      return { tone: 'muted', label: 'fundo fechado' };
    case 'nao_avaliada':
      return { tone: 'soft', label: 'cadastro incompleto' };
    default:
      return { tone: 'muted', label: coverage.situacao };
  }
}

/** A pressão de caixa: só aparece quando existe, em terracota. */
export function pressureChip(underPressure: boolean | null | undefined): Chip | null {
  return underPressure ? { tone: 'alert', label: 'sob pressão' } : null;
}

const fundRank = (fund: FundRow): number => {
  const run = fund.ultima_execucao;
  if (!run) return 3;
  if (run.resultado.pressao.sob_pressao) return 0;
  if (run.resultado.cobertura.cobre === false) return 1;
  return 2;
};

/** Sob pressão primeiro, depois os que não cobrem, depois os demais, os sem avaliação por último. */
export function sortFunds(rows: FundRow[]): FundRow[] {
  return [...rows].sort(
    (a, b) => fundRank(a) - fundRank(b) || a.fundo.localeCompare(b.fundo, 'pt-BR')
  );
}

export interface OverviewSummary {
  evaluated: number;
  underPressure: number;
  notAssessed: number;
  plannedRedemptions: number;
  cashToday: number;
}

/** Só conta e soma o que já veio gravado: a tela nunca refaz a avaliação. */
export function summarize(rows: FundRow[]): OverviewSummary {
  const summary: OverviewSummary = {
    evaluated: 0,
    underPressure: 0,
    notAssessed: 0,
    plannedRedemptions: 0,
    cashToday: 0,
  };
  for (const row of rows) {
    summary.plannedRedemptions += row.resgates_previstos;
    const run = row.ultima_execucao;
    if (!run) continue;
    summary.evaluated += 1;
    if (run.resultado.pressao.sob_pressao) summary.underPressure += 1;
    if (run.resultado.cobertura.situacao === 'nao_avaliada') summary.notAssessed += 1;
    summary.cashToday += run.resultado.curva.caixa_de_hoje ?? 0;
  }
  return summary;
}

/** Frase do resultado de "Avaliar agora". */
export function runSummary(result: {
  avaliados: number;
  sem_carteira: number;
  sob_pressao: number;
  pendencias_de_cadastro: number;
}): string {
  const base = `${result.avaliados} fundos avaliados, ${result.sob_pressao} sob pressão, ${result.pendencias_de_cadastro} pendências de cadastro abertas.`;
  return result.sem_carteira > 0 ? `${base} ${result.sem_carteira} sem carteira.` : base;
}

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
};

/** A fonte da carteira lida, como a pessoa a lê. */
export function portfolioSourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

export const DEFAULT_ASSET_LIMIT = 30;

export interface AssetSelection {
  rows: AssetByTerm[];
  /** Quantos ativos passam pelo filtro de natureza, mostrados ou não. */
  total: number;
}

/** Os maiores ativos primeiro; filtra por natureza e corta nos 30 maiores até "ver todos". */
export function selectAssets(
  assets: AssetByTerm[],
  nature: string,
  showAll: boolean,
  limit = DEFAULT_ASSET_LIMIT
): AssetSelection {
  const filtered = assets
    .filter((asset) => nature === '' || (asset.natureza_nome ?? asset.natureza ?? '') === nature)
    .sort((a, b) => b.valor - a.valor);
  return { rows: showAll ? filtered : filtered.slice(0, limit), total: filtered.length };
}

/** As naturezas que aparecem nos ativos, sem repetir, em ordem alfabética. */
export function natureOptions(assets: AssetByTerm[]): string[] {
  const names = new Set<string>();
  for (const asset of assets) {
    const name = asset.natureza_nome ?? asset.natureza;
    if (name) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export const LADDER_KIND_LABELS: Record<string, string> = {
  abertura: 'Abertura',
  resgate: 'Resgate',
  entrada: 'Entrada do plano de ação',
};

export function ladderKindLabel(kind: string): string {
  return LADDER_KIND_LABELS[kind] ?? kind;
}

/** Resgates */

export type SituationFilter = 'previsto' | 'liquidado' | 'cancelado' | 'todos';
export const SITUATION_FILTERS: SituationFilter[] = ['previsto', 'liquidado', 'cancelado', 'todos'];

export const SITUATION_FILTER_LABELS: Record<SituationFilter, string> = {
  previsto: 'Previstos',
  liquidado: 'Liquidados',
  cancelado: 'Cancelados',
  todos: 'Todos',
};

/** Lê o filtro da URL; valor desconhecido cai em "previstos". */
export function parseSituationFilter(raw: string | null): SituationFilter {
  return SITUATION_FILTERS.find((filter) => filter === raw) ?? 'previsto';
}

const SITUATION_LABELS: Record<string, string> = {
  previsto: 'Previsto',
  liquidado: 'Liquidado',
  cancelado: 'Cancelado',
};

export function situationLabel(situation: string): string {
  return SITUATION_LABELS[situation] ?? situation;
}

const KIND_LABELS: Record<string, string> = {
  resgate: 'Resgate',
  entrada: 'Entrada (plano de ação)',
};

export function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

export function filterRedemptions(rows: Redemption[], filter: SituationFilter): Redemption[] {
  return filter === 'todos' ? rows : rows.filter((row) => row.situacao === filter);
}

/** Quem liquida primeiro vem primeiro; empate por cliente. */
export function sortRedemptions(rows: Redemption[]): Redemption[] {
  return [...rows].sort(
    (a, b) =>
      a.data_de_liquidacao.localeCompare(b.data_de_liquidacao) ||
      a.cliente.localeCompare(b.cliente, 'pt-BR')
  );
}

/** Previsto cuja liquidação já passou: atraso, em terracota. */
export function isOverdueRedemption(row: Redemption, today: string): boolean {
  return row.situacao === 'previsto' && row.data_de_liquidacao < today;
}

/** Números e datas */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Data ISO válida ou nulo: a data digitada é entrada externa. */
export function parseIsoDate(raw: string | null): string | null {
  return raw !== null && ISO_DATE.test(raw) ? raw : null;
}

/** Número digitado em pt-BR ("1.234,56") ou com ponto ("20.5"); vazio ou inválido vira nulo. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim();
  if (text === '') return null;
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Vazio é "não informado" (nulo); texto que não é número vira NaN, que o Zod recusa. */
function numberOrNaN(raw: string): number | null {
  if (raw.trim() === '') return null;
  return parseDecimal(raw) ?? Number.NaN;
}

/** O número como entra no campo, com vírgula e 2 casas: 1234.5 vira "1234,50". */
export function toInputNumber(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

type Failure = { ok: false; message: string };

function firstMessage(error: { issues: { message: string }[] }): Failure {
  return { ok: false, message: error.issues[0]?.message ?? 'Confira os campos.' };
}

/** Formulário de resgate */

export interface RedemptionForm {
  classId: string;
  /** O papel de cotista do cadastro; vazio = não apontado. */
  holderId: string;
  kind: string;
  client: string;
  pco: string;
  order: string;
  quotation: string;
  settlement: string;
  shares: string;
  total: boolean;
  value: string;
  note: string;
}

export function initialRedemptionForm(): RedemptionForm {
  return {
    classId: '',
    holderId: '',
    kind: 'resgate',
    client: '',
    pco: '',
    order: '',
    quotation: '',
    settlement: '',
    shares: '',
    total: false,
    value: '',
    note: '',
  };
}

/** Valida o formulário e monta o corpo de `POST /redemptions`. */
export function buildRedemptionBody(
  fundId: string,
  form: RedemptionForm
): { ok: true; body: RedemptionBody } | Failure {
  const parsed = redemptionBodySchema.safeParse({
    fundo_id: fundId,
    classe_id: form.classId || null,
    ...(form.classId && form.holderId ? { papel_id: form.holderId } : {}),
    tipo: form.kind,
    cliente: form.client,
    codigo_pco: form.pco.trim() || null,
    data_do_pedido: form.order || null,
    data_de_cotizacao: form.quotation || null,
    data_de_liquidacao: form.settlement,
    cotas: numberOrNaN(form.shares),
    resgate_total: form.total,
    valor: numberOrNaN(form.value),
    observacao: form.note.trim() || null,
  });
  return parsed.success ? { ok: true, body: parsed.data } : firstMessage(parsed.error);
}

/** Política de caixa */

export interface PolicyForm {
  minPct: string;
  manualCash: string;
  considerPlan: boolean;
  note: string;
  since: string;
}

export function initialPolicyForm(today: string): PolicyForm {
  return { minPct: '', manualCash: '', considerPlan: false, note: '', since: today };
}

export function buildPolicyBody(
  fundId: string,
  form: PolicyForm
): { ok: true; body: PolicyBody } | Failure {
  const parsed = policyBodySchema.safeParse({
    fundo_id: fundId,
    caixa_minimo_pct: numberOrNaN(form.minPct),
    caixa_manual: numberOrNaN(form.manualCash),
    considerar_plano: form.considerPlan,
    nota: form.note,
    vigencia_desde: form.since,
  });
  return parsed.success ? { ok: true, body: parsed.data } : firstMessage(parsed.error);
}

/** Perfil de liquidez de cota */

export interface ProfileForm {
  dailyTurnover: string;
  term: string;
  note: string;
  since: string;
}

export function initialProfileForm(today: string): ProfileForm {
  return { dailyTurnover: '', term: '', note: '', since: today };
}

export function buildProfileBody(
  instrumentId: string,
  form: ProfileForm
): { ok: true; body: ProfileBody } | Failure {
  const parsed = profileBodySchema.safeParse({
    instrumento_id: instrumentId,
    giro_diario: numberOrNaN(form.dailyTurnover),
    prazo_de_resgate: numberOrNaN(form.term),
    nota: form.note,
    vigencia_desde: form.since,
  });
  return parsed.success ? { ok: true, body: parsed.data } : firstMessage(parsed.error);
}

export function buildEndDate(raw: string): { ok: true; date: string } | Failure {
  const parsed = endProfileFormSchema.safeParse({ ate: raw });
  return parsed.success ? { ok: true, date: parsed.data.ate } : firstMessage(parsed.error);
}

export function buildCancelReason(raw: string): { ok: true; reason: string } | Failure {
  const parsed = cancelFormSchema.safeParse({ motivo: raw });
  return parsed.success ? { ok: true, reason: parsed.data.motivo } : firstMessage(parsed.error);
}

/** A política vigente é a sem fim; as demais são histórico, da mais nova para a mais antiga. */
export function sortPolicies<T extends { vigencia_desde: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.vigencia_desde.localeCompare(a.vigencia_desde));
}
