import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { EMPTY_VALUE, formatCnpj, formatNumber } from '@/shared/utils/format';

import {
  breachDetailsSchema,
  ruleBodySchema,
  type BaseRow,
  type Breach,
  type BreachEventType,
  type Option,
  type RuleBody,
  type RuleDirection,
  type RuleResult,
  type RuleSeverity,
  type RuleStatus,
} from '../schemas/compliance.schemas';

export const ROUTE = '/operacao/controle/enquadramento';

/** "Fundo › Classe"; sem classe, o fundo inteiro. */
export function baseLabel(fund: string | null, className: string | null): string {
  if (!fund && !className) return EMPTY_VALUE;
  return [fund, className].filter((part): part is string => Boolean(part)).join(' › ');
}

export type Tab = 'bases' | 'rompimentos' | 'regras' | 'configuracao';
export const TABS: Tab[] = ['bases', 'rompimentos', 'regras', 'configuracao'];

export const TAB_LABELS: Record<Tab, string> = {
  bases: 'Bases',
  rompimentos: 'Rompimentos',
  regras: 'Regras',
  configuracao: 'Configuração',
};

/** Lê a aba da URL; valor desconhecido cai em "bases". */
export function parseTab(raw: string | null): Tab {
  return TABS.find((tab) => tab === raw) ?? 'bases';
}

export type BreachFilter = 'aberto' | 'excecao' | 'resolvido' | 'todos';
export const BREACH_FILTERS: BreachFilter[] = ['aberto', 'excecao', 'resolvido', 'todos'];

export const BREACH_FILTER_LABELS: Record<BreachFilter, string> = {
  aberto: 'Abertos',
  excecao: 'Com exceção',
  resolvido: 'Resolvidos',
  todos: 'Todos',
};

/** Lê o filtro da URL; valor desconhecido cai em "aberto". */
export function parseBreachFilter(raw: string | null): BreachFilter {
  return BREACH_FILTERS.find((filter) => filter === raw) ?? 'aberto';
}

/** Consulta de `GET /breaches`; "todos" não filtra a situação. */
export function buildBreachesQuery(filter: BreachFilter): URLSearchParams {
  const query = new URLSearchParams();
  if (filter !== 'todos') query.set('situacao', filter);
  return query;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Data ISO válida ou nulo: a URL é entrada externa. */
export function parseIsoDate(raw: string | null): string | null {
  return raw !== null && ISO_DATE.test(raw) ? raw : null;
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

/** O limite com o sentido: "máx. 20,0%" ou "mín. 50,0%". */
export function formatLimit(direction: RuleDirection, limit: number): string {
  return `${direction === 'max' ? 'máx.' : 'mín.'} ${formatPct(limit)}`;
}

const SHORT_NAMES: Record<string, string> = {
  issuer_max: 'Emissor',
  asset_max: 'Ativo',
  indexador_max: 'Indexador',
  top_issuers_max: 'Maiores emissores',
  segment_min: 'Segmento mín.',
  segment_max: 'Segmento máx.',
};

/** Nome curto da regra para o chip; tipo desconhecido usa o nome inteiro. */
export function shortRuleName(rule: { tipo: string; nome: string }): string {
  return SHORT_NAMES[rule.tipo] ?? rule.nome;
}

export type RuleTone = 'neutral' | 'alert' | 'blocking' | 'muted';

/** Tom da regra na última execução: dentro é neutro; fora segue a severidade. */
export function ruleTone(status: RuleStatus, severity: RuleSeverity): RuleTone {
  if (status === 'ok') return 'neutral';
  if (status === 'nao_se_aplica') return 'muted';
  return severity === 'bloqueante' ? 'blocking' : 'alert';
}

/** Rótulo da situação de uma regra na última execução. */
export function ruleStatusLabel(status: RuleStatus, severity: RuleSeverity): string {
  if (status === 'ok') return 'dentro do limite';
  if (status === 'nao_se_aplica') return 'não se aplica';
  return severity === 'bloqueante' ? 'fora do limite · bloqueante' : 'fora do limite · alerta';
}

/** Texto do chip: "Emissor · 25,0% / 20,0%" ou "Emissor · não se aplica". */
export function ruleChipText(rule: RuleResult): string {
  const name = shortRuleName(rule);
  if (rule.situacao === 'nao_se_aplica' || rule.valor === null) return `${name} · não se aplica`;
  return `${name} · ${formatPct(rule.valor)} / ${formatPct(rule.limite)}`;
}

const RULE_RANK = (rule: RuleResult): number => {
  if (rule.situacao === 'rompida') return rule.severidade === 'bloqueante' ? 0 : 1;
  return rule.situacao === 'ok' ? 2 : 3;
};

/** As regras fora do limite primeiro (bloqueante, alerta), depois as dentro, depois as que não se aplicam. */
export function sortRules(rules: RuleResult[]): RuleResult[] {
  return [...rules].sort(
    (a, b) => RULE_RANK(a) - RULE_RANK(b) || a.nome.localeCompare(b.nome, 'pt-BR')
  );
}

/** As bases com regra fora do limite primeiro; depois por nome. */
export function sortBases(rows: BaseRow[]): BaseRow[] {
  const broken = (row: BaseRow) => ((row.ultima_execucao?.rompidas ?? 0) > 0 ? 0 : 1);
  return [...rows].sort(
    (a, b) =>
      broken(a) - broken(b) ||
      baseLabel(a.fundo, a.classe).localeCompare(baseLabel(b.fundo, b.classe), 'pt-BR')
  );
}

/** Bloqueantes primeiro, os mais antigos antes, depois por fundo. */
export function sortBreaches(rows: Breach[]): Breach[] {
  const rank = (row: Breach) => (row.severidade === 'bloqueante' ? 0 : 1);
  return [...rows].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.desde.localeCompare(b.desde) ||
      baseLabel(a.fundo, a.classe).localeCompare(baseLabel(b.fundo, b.classe), 'pt-BR')
  );
}

export interface OverviewSummary {
  evaluated: number;
  outOfLimit: number;
  openBreaches: number;
  blocking: number;
  withException: number;
}

/** Só conta linhas do resultado gravado: a tela nunca recalcula regra. */
export function summarize(rows: BaseRow[]): OverviewSummary {
  const summary: OverviewSummary = {
    evaluated: 0,
    outOfLimit: 0,
    openBreaches: 0,
    blocking: 0,
    withException: 0,
  };
  for (const row of rows) {
    summary.openBreaches += row.abertos;
    summary.withException += row.com_excecao;
    if (!row.ultima_execucao) continue;
    summary.evaluated += 1;
    summary.blocking += row.ultima_execucao.bloqueantes;
    if (row.ultima_execucao.rompidas > 0) summary.outOfLimit += 1;
  }
  return summary;
}

export const BREACH_EVENT_LABELS: Record<BreachEventType, string> = {
  aberto: 'Rompimento aberto',
  atualizado: 'Valor atualizado',
  pedido_de_excecao: 'Exceção pedida',
  excecao_aprovada: 'Exceção aprovada',
  excecao_vencida: 'Exceção vencida',
  resolvido: 'Resolvido',
};

export function breachEventLabel(type: BreachEventType): string {
  return BREACH_EVENT_LABELS[type];
}

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
};

/** A fonte da carteira lida, como a pessoa a lê. */
export function portfolioSourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}

/** Data e hora de um instante ISO, no fuso de São Paulo. */
export function formatInstant(iso: string): string {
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

/** Frase do resultado de "Avaliar agora". */
export function runSummary(result: {
  avaliadas: number;
  sem_carteira: number;
  novos: number;
  mantidos: number;
  resolvidos: number;
}): string {
  const base = `${result.avaliadas} bases avaliadas: ${result.novos} novos, ${result.mantidos} mantidos, ${result.resolvidos} resolvidos.`;
  return result.sem_carteira > 0 ? `${base} ${result.sem_carteira} sem carteira.` : base;
}

export interface ReadDetails {
  composition: { label: string; value: number; pct: number }[];
  clause: string | null;
  model: boolean;
  securitizer: boolean;
}

/** Lê `detalhes` com tolerância: qualquer forma inesperada vira "sem detalhes". */
export function readBreachDetails(raw: unknown): ReadDetails {
  const parsed = breachDetailsSchema.safeParse(raw);
  if (!parsed.success) return { composition: [], clause: null, model: false, securitizer: false };
  const data = parsed.data;
  return {
    composition: data.composicao ?? [],
    clause: data.clausula?.trim() ? data.clausula : null,
    model: data.modelo === true,
    securitizer: data.mede_securitizadora === true,
  };
}

/** Número digitado em pt-BR ("20,5") ou com ponto; vazio ou inválido vira nulo. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (text === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export type TargetKind = 'segment' | 'cnpj' | 'text' | 'count' | 'none';

/** Que tipo de alvo cada tipo de regra pede. */
export function targetKind(type: string): TargetKind {
  switch (type) {
    case 'segment_min':
    case 'segment_max':
      return 'segment';
    case 'issuer_max':
      return 'cnpj';
    case 'indexador_max':
      return 'text';
    case 'top_issuers_max':
      return 'count';
    default:
      return 'none';
  }
}

/** O alvo da regra como a pessoa lê: o nome do segmento, o CNPJ com máscara, "5 maiores". */
export function targetText(
  type: string,
  target: string | number | null | undefined,
  segments: Option[]
): string | null {
  if (target === null || target === undefined || String(target).trim() === '') return null;
  const text = String(target);
  switch (targetKind(type)) {
    case 'segment':
      return segments.find((segment) => segment.id === text)?.nome ?? text;
    case 'count':
      return `${text} maiores`;
    case 'cnpj':
      return formatCnpj(text) ?? text;
    default:
      return text;
  }
}

export interface RuleForm {
  fundId: string;
  classId: string;
  name: string;
  type: string;
  target: string;
  limit: string;
  severity: string;
  source: string;
  clause: string;
  note: string;
  since: string;
}

export function initialRuleForm(today: string): RuleForm {
  return {
    fundId: '',
    classId: '',
    name: '',
    type: '',
    target: '',
    limit: '',
    severity: 'alerta',
    source: '',
    clause: '',
    note: '',
    since: today,
  };
}

/** O valor inicial do alvo ao trocar o tipo: as maiores N começam em 5. */
export function defaultTarget(type: string): string {
  return targetKind(type) === 'count' ? '5' : '';
}

type Failure = { ok: false; message: string };
type Built = { ok: true; body: RuleBody } | Failure;
type BuiltTarget = { ok: true; value: string | null } | Failure;

function buildTarget(type: string, raw: string): BuiltTarget {
  const text = raw.trim();
  switch (targetKind(type)) {
    case 'segment':
      return text ? { ok: true, value: text } : { ok: false, message: 'Escolha o segmento.' };
    case 'cnpj': {
      const digits = text.replace(/\D/g, '');
      if (!digits) return { ok: true, value: null };
      return digits.length === 14
        ? { ok: true, value: digits }
        : { ok: false, message: 'O CNPJ do emissor precisa ter 14 dígitos.' };
    }
    case 'text':
      return { ok: true, value: text || null };
    case 'count': {
      const count = Number(text);
      return Number.isInteger(count) && count >= 2 && count <= 20
        ? { ok: true, value: String(count) }
        : { ok: false, message: 'O número de emissores vai de 2 a 20.' };
    }
    default:
      return { ok: true, value: null };
  }
}

/** Valida o formulário e monta o corpo de `POST /rules`. */
export function buildRuleBody(form: RuleForm): Built {
  const target = buildTarget(form.type, form.target);
  if (!target.ok) return target;
  const parsed = ruleBodySchema.safeParse({
    fundo_id: form.fundId,
    classe_id: form.classId || null,
    nome: form.name,
    tipo: form.type,
    alvo: target.value,
    limite: parseDecimal(form.limit),
    severidade: form.severity,
    fonte: form.source,
    clausula: form.clause,
    observacao: form.note.trim() || null,
    vigencia_desde: form.since,
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Confira os campos.' };
  }
  return { ok: true, body: parsed.data };
}

/** A exceção só vale numa data futura. */
export function isFutureDate(date: string, today: string): boolean {
  return ISO_DATE.test(date) && date > today;
}
