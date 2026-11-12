import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { EMPTY_VALUE, formatCurrency } from '@/shared/utils/format';

import type { BreakUnit, ChangeKind, EventType } from '../schemas/reconciliation.schemas';

export const ROUTE = '/operacao/backoffice/reconciliacao';

/** "Fundo › Classe". */
export function classLabel(fund: string | null, className: string | null): string {
  return [fund, className].filter((part): part is string => Boolean(part)).join(' › ');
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

export type View = 'quebras' | 'classes' | 'investigacao';
export const VIEWS: View[] = ['quebras', 'classes', 'investigacao'];

export type Situation = 'aberta' | 'justificada' | 'resolvida';
export const SITUATIONS: Situation[] = ['aberta', 'justificada', 'resolvida'];

export const SITUATION_LABELS: Record<Situation, string> = {
  aberta: 'Abertas',
  justificada: 'Justificadas',
  resolvida: 'Resolvidas',
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Lê a visão da URL; valor desconhecido cai em "quebras". */
export function parseView(raw: string | null): View {
  return VIEWS.find((view) => view === raw) ?? 'quebras';
}

/** Lê a situação da URL; valor desconhecido cai em "aberta". */
export function parseSituation(raw: string | null): Situation {
  return SITUATIONS.find((situation) => situation === raw) ?? 'aberta';
}

/** Data ISO válida ou nulo: a URL é entrada externa. */
export function parseIsoDate(raw: string | null): string | null {
  return raw !== null && ISO_DATE.test(raw) ? raw : null;
}

/** Consulta de `GET /breaks`. */
export function buildBreaksQuery(situation: Situation, classId: string): URLSearchParams {
  const query = new URLSearchParams({ situacao: situation });
  if (classId) query.set('classe_id', classId);
  return query;
}

/** Consulta de `GET /investigation`; a data é opcional (padrão: a carteira mais recente). */
export function buildInvestigationQuery(classId: string, date: string | null): URLSearchParams {
  const query = new URLSearchParams({ classe_id: classId });
  if (date) query.set('data', date);
  return query;
}

/** Endereço da visão Investigação para uma classe e, se houver, uma data. */
export function investigationHref(pathname: string, classId: string, date: string | null): string {
  const query = new URLSearchParams({ visao: 'investigacao', classe: classId });
  // `data` é a data de referência da faixa de Operação: a carteira investigada tem nome próprio.
  if (date) query.set('carteira', date);
  return `${pathname}?${query.toString()}`;
}

/** Número com até 8 casas, sem zeros à direita: "1.234,5678". */
export function formatPrecise(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return EMPTY_VALUE;
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 8 });
}

/** Valor em moeda; quantidade, preço e cota como número com até 8 casas. */
export function formatByUnit(value: number | null | undefined, unit: BreakUnit): string {
  return unit === 'valor' ? formatCurrency(value) : formatPrecise(value);
}

/** "dd/mm" de uma data ISO. */
export function formatDayMonth(isoDate: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(isoDate);
  return match ? `${match[2]}/${match[1]}` : EMPTY_VALUE;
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

/** Desde quando a quebra existe e em quantas carteiras. */
export function ageLabel(since: string, occurrences: number): string {
  const base = `desde ${formatDayMonth(since)}`;
  return occurrences > 1 ? `${base} · ${occurrences} carteiras` : base;
}

export const EVENT_LABELS: Record<EventType, string> = {
  aberta: 'Quebra aberta',
  atualizada: 'Diferença atualizada',
  causa: 'Causa apontada',
  chamado: 'Chamado registrado com o administrador',
  pedido_de_justificativa: 'Justificativa pedida',
  justificada: 'Justificada',
  resolvida: 'Resolvida',
};

export function eventLabel(type: EventType): string {
  return EVENT_LABELS[type];
}

export const CHANGE_LABELS: Record<ChangeKind, string> = {
  entrou: 'entrou',
  saiu: 'saiu',
  alterado: 'alterado',
  igual: 'igual',
};

export function changeLabel(kind: ChangeKind): string {
  return CHANGE_LABELS[kind];
}

/** Lê `dados.referencia` do evento de chamado; qualquer outra forma vira nulo. */
export function ticketReference(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null;
  const reference = (data as Record<string, unknown>).referencia;
  return typeof reference === 'string' && reference.trim() !== '' ? reference : null;
}

/** Data vizinha na lista de datas (mais nova primeiro): `older` vai ao dia anterior. */
export function neighborDate(
  dates: string[],
  current: string,
  direction: 'older' | 'newer'
): string | null {
  const index = dates.indexOf(current);
  if (index < 0) return null;
  return dates[direction === 'older' ? index + 1 : index - 1] ?? null;
}

/** Sentido do saldo de provisão: C é a receber; D, a pagar. */
export function provisionSide(direction: string): string {
  if (direction === 'C') return 'A receber';
  if (direction === 'D') return 'A pagar';
  return direction;
}

export interface PolicyTexts {
  quantity: string;
  price: string;
  value: string;
  quota: string;
}

/** A política de tolerância como texto para a tela. */
export function policyTexts(policy: {
  quantidade_relativa: number;
  preco_relativo: number;
  valor_piso: number;
  valor_relativo: number;
  cota_pb: number;
}): PolicyTexts {
  const percent = (fraction: number) =>
    `${(fraction * 100).toLocaleString('pt-BR', { maximumFractionDigits: 6 })}%`;
  return {
    quantity: percent(policy.quantidade_relativa),
    price: percent(policy.preco_relativo),
    value: `${formatCurrency(policy.valor_piso)} ou ${percent(policy.valor_relativo)}`,
    quota: `${policy.cota_pb.toLocaleString('pt-BR')} pb`,
  };
}

/** Frase do resultado de uma execução. */
export function runSummary(result: {
  quebras: number;
  novas: number;
  mantidas: number;
  resolvidas: number;
}): string {
  if (result.quebras === 0) {
    return result.resolvidas > 0
      ? `0 quebras: o livro bate com o administrador (${result.resolvidas} resolvidas).`
      : '0 quebras: o livro bate com o administrador.';
  }
  return `${result.quebras} quebras: ${result.novas} novas, ${result.mantidas} mantidas, ${result.resolvidas} resolvidas.`;
}

/** Frase do resultado da conferência dos arquivos. */
export function fileCheckSummary(result: {
  classes: number;
  carteiras: number;
  novas: number;
  mantidas: number;
}): string {
  if (result.carteiras === 0) return 'Todas as carteiras do administrador fecham consigo mesmas.';
  return `${result.carteiras} carteiras de ${result.classes} classes não fecham consigo mesmas (${result.novas} quebras novas, ${result.mantidas} mantidas).`;
}

/** O nome da fonte da carteira do administrador, como a pessoa lê. */
const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
  sistema_anterior: 'Sistema anterior',
  manual: 'Manual',
};

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}
