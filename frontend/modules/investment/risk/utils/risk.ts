import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { EMPTY_VALUE, formatCurrency, formatNumber } from '@/shared/utils/format';

import {
  endScenarioFormSchema,
  scenarioBodySchema,
  shockSchema,
  type LiquiditySnapshot,
  type Option,
  type Scenario,
  type ScenarioBody,
  type ScenarioShock,
} from '../schemas/risk.schemas';

/** A página irmã onde o fundo aparece com a curva de liquidez; só um endereço, nunca um import. */
export const LIQUIDITY_ROUTE = '/operacao/controle/liquidez';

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

/** Números */

const MINUS = '−';

function signOf(value: number): string {
  if (value > 0) return '+';
  if (value < 0) return MINUS;
  return '';
}

const isMissing = (value: number | null | undefined): value is null | undefined =>
  value === null || value === undefined || Number.isNaN(value);

/** Percentual que a API já manda em % (0,16 = 0,16%), com 1 casa por padrão: "20,0%". */
export function formatPct(value: number | null | undefined, digits = 1): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `${formatNumber(value, digits)}%`;
}

/** Percentual com sinal explícito: perda leva "−", ganho leva "+". A cor não muda. */
export function signedPct(value: number | null | undefined, digits = 1): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `${signOf(value)}${formatNumber(Math.abs(value), digits)}%`;
}

/** Moeda com sinal explícito: "−R$ 5.200.000,00" para perda. */
export function signedCurrency(value: number | null | undefined): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `${signOf(value)}${formatCurrency(Math.abs(value))}`;
}

/** Número puro (HHI com 3 casas, emissores efetivos com 1). */
export function formatIndex(value: number | null | undefined, digits = 3): string {
  return formatNumber(value, digits);
}

/** A largura da barra em %: entre 0 e 100, nunca negativa nem acima da caixa. */
export function barWidth(pct: number | null | undefined): number {
  if (isMissing(pct)) return 0;
  return Math.min(100, Math.max(0, pct));
}

/** O que a pessoa lê da cobertura de liquidez de um fundo. */
export type ChipTone = 'neutral' | 'alert' | 'soft' | 'muted';

export interface Chip {
  tone: ChipTone;
  label: string;
}

/** Cobertura de liquidez vinda do resumo; falta de avaliação não vira número. */
export function liquidityChip(snapshot: LiquiditySnapshot | null | undefined): Chip {
  if (!snapshot) return { tone: 'muted', label: 'sem avaliação de liquidez' };
  if (snapshot.sob_pressao) return { tone: 'alert', label: 'sob pressão' };
  switch (snapshot.cobertura) {
    case 'avaliada':
      return { tone: 'neutral', label: 'cobertura avaliada' };
    case 'nao_se_aplica':
      return { tone: 'muted', label: 'fundo fechado' };
    case 'nao_avaliada':
      return { tone: 'soft', label: 'cadastro incompleto' };
    default:
      return { tone: 'muted', label: snapshot.cobertura };
  }
}

/** Frase do resultado de "Avaliar agora". */
export function runSummary(result: {
  avaliados: number;
  sem_carteira: number;
  cenarios: number;
}): string {
  const base = `${result.avaliados} fundos avaliados, ${result.cenarios} cenários usados.`;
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

/** Cenários */

export function isCurrent(scenario: Scenario): boolean {
  return scenario.vigencia_ate === null || scenario.vigencia_ate === undefined;
}

/** Vigentes primeiro; dentro de cada grupo, o mais novo primeiro. */
export function sortScenarios(rows: Scenario[]): Scenario[] {
  return [...rows].sort(
    (a, b) =>
      Number(isCurrent(b)) - Number(isCurrent(a)) ||
      b.vigencia_desde.localeCompare(a.vigencia_desde) ||
      a.nome.localeCompare(b.nome, 'pt-BR')
  );
}

/** Lista curta dos choques: "Ação −30%, Cota de FII −20%…". */
export function shocksSummary(shocks: ScenarioShock[], limit = 4): string {
  const shown = shocks.slice(0, limit).map((shock) => {
    const digits = Number.isInteger(shock.choque_pct) ? 0 : 1;
    return `${shock.categoria_nome ?? shock.categoria} ${signedPct(shock.choque_pct, digits)}`;
  });
  const text = shown.join(', ');
  return shocks.length > limit ? `${text}…` : text;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Data ISO válida ou nulo: a data digitada é entrada externa. */
export function parseIsoDate(raw: string | null): string | null {
  return raw !== null && ISO_DATE.test(raw) ? raw : null;
}

/** Número digitado em pt-BR ("-30,5") ou com ponto ("-30.5"); vazio ou inválido vira nulo. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace('−', '-');
  if (text === '') return null;
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Mensagem do choque fora da faixa (−100% a 1.000%) ou nulo quando vale. */
export function validateShock(value: number): string | null {
  const parsed = shockSchema.safeParse(value);
  if (parsed.success) return null;
  return parsed.error.issues[0]?.message ?? 'Choque inválido.';
}

type Failure = { ok: false; message: string };

export interface ScenarioForm {
  name: string;
  description: string;
  owner: string;
  since: string;
  /** O choque digitado por categoria, em %; vazio é "sem choque". */
  shocks: Record<string, string>;
}

export function initialScenarioForm(today: string): ScenarioForm {
  return { name: '', description: '', owner: '', since: today, shocks: {} };
}

/** Valida o formulário e monta o corpo de `POST /scenarios` só com as categorias preenchidas. */
export function buildScenarioBody(
  form: ScenarioForm,
  categories: Option[]
): { ok: true; body: ScenarioBody } | Failure {
  const shocks: Record<string, number> = {};
  for (const category of categories) {
    const raw = form.shocks[category.id] ?? '';
    if (raw.trim() === '') continue;
    const value = parseDecimal(raw);
    if (value === null) {
      return { ok: false, message: `O choque de ${category.nome} precisa ser um número.` };
    }
    const problem = validateShock(value);
    if (problem) return { ok: false, message: `${category.nome}: ${problem}` };
    shocks[category.id] = value;
  }
  const parsed = scenarioBodySchema.safeParse({
    nome: form.name,
    descricao: form.description,
    choques: shocks,
    dono: form.owner,
    vigencia_desde: form.since,
  });
  return parsed.success
    ? { ok: true, body: parsed.data }
    : { ok: false, message: parsed.error.issues[0]?.message ?? 'Confira os campos.' };
}

export function buildEndDate(raw: string): { ok: true; date: string } | Failure {
  const parsed = endScenarioFormSchema.safeParse({ ate: raw });
  return parsed.success
    ? { ok: true, date: parsed.data.ate }
    : { ok: false, message: parsed.error.issues[0]?.message ?? 'Informe uma data válida.' };
}
