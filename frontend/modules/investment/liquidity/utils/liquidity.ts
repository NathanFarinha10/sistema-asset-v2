import { EMPTY_VALUE, formatNumber } from '@/shared/utils/format';

import {
  endProfileFormSchema,
  policyBodySchema,
  profileBodySchema,
  type AssetByTerm,
  type Coverage,
  type CurveStep,
  type PolicyBody,
  type ProfileBody,
} from '../schemas/liquidity.schemas';

/** A página do cadastro onde os prazos e o condomínio do fundo se preenchem. */
export const REGISTRATION_FUNDS_ROUTE = '/cadastro/fundos';

/** A página do Passivo, onde os cotistas se lançam. */
export const LIABILITIES_ROUTE = '/operacao/backoffice/passivo';

/**
 * O link para as movimentações do fundo (Fundo › Carteira › Movimentações): a captação a
 * liquidar lançada ali é a fila de resgates e de entradas da análise de liquidez.
 */
export function movementsHref(fundId: string): string {
  return `/operacao/fundos/${encodeURIComponent(fundId)}/carteira/movimentacoes`;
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

/** Números e datas */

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

/** A parte do giro diário que a liquidez conta ao vender: de 1 a 100%; fora disso, nulo. */
export function parseSharePct(raw: string): number | null {
  const value = parseDecimal(raw);
  return value !== null && value >= 1 && value <= 100 ? value : null;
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

/** A política vigente é a sem fim; as demais são histórico, da mais nova para a mais antiga. */
export function sortPolicies<T extends { vigencia_desde: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.vigencia_desde.localeCompare(a.vigencia_desde));
}
