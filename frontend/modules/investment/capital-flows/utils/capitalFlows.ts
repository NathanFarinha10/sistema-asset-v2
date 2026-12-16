import type { CorrectInput, FlowInput } from '../services/capitalFlows.service';

import type { CapitalFlow, FundFlows } from '../schemas/capitalFlows.schemas';

/** "1.234,56" e "1234.56" viram número; vazio ou lixo viram nulo (nunca zero). */
export function parseAmount(text: string): number | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes(',') ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export interface FlowForm {
  classId: string;
  /** A data de solicitação (quando o cotista pediu). */
  requestDate: string;
  /** A data de liquidação (quando o dinheiro entra ou sai); pode ser futura. */
  settlementDate: string;
  amount: string;
  quotas: string;
  offering: string;
  /** A que o lançamento se refere (para o analista saber do que se trata). */
  label: string;
  note: string;
}

export const emptyFlowForm = (classId: string, today: string): FlowForm => ({
  classId,
  requestDate: today,
  settlementDate: today,
  amount: '',
  quotas: '',
  offering: '',
  label: '',
  note: '',
});

/** Hoje na data local (AAAA-MM-DD): o `toISOString` viraria o dia no fim da tarde, em UTC. */
export const todayIso = (): string => new Date().toLocaleDateString('en-CA');

const asInput = (value: number | null): string =>
  value === null ? '' : String(value).replace('.', ',');

/** O formulário já preenchido com o lançamento, para corrigir. */
export const flowToForm = (flow: CapitalFlow): FlowForm => ({
  classId: flow.classe_id,
  requestDate: flow.data_solicitacao ?? '',
  settlementDate: flow.data_liquidacao,
  amount: asInput(flow.valor),
  quotas: asInput(flow.cotas),
  offering: flow.oferta ?? '',
  label: flow.identificacao ?? '',
  note: flow.nota ?? '',
});

export type FlowBuild = { ok: true; body: FlowInput } | { ok: false; message: string };

/**
 * Monta o corpo do lançamento a partir do formulário e confere o que dá para conferir antes da
 * API (a API repete a conferência: ela é quem manda). A oferta só vai quando o fundo é fechado.
 */
export function buildFlowBody(
  kind: 'aporte' | 'resgate',
  form: FlowForm,
  rules: FundFlows['aceita'],
  today: string
): FlowBuild {
  if (!form.classId) return { ok: false, message: 'Escolha a subclasse.' };
  if (!form.settlementDate) return { ok: false, message: 'Informe a data de liquidação.' };
  if (kind === 'resgate' && !form.requestDate) {
    return { ok: false, message: 'Informe a data de solicitação do resgate.' };
  }
  if (form.requestDate && form.requestDate > today) {
    return { ok: false, message: 'A data de solicitação não pode ser futura.' };
  }
  if (form.requestDate && form.settlementDate < form.requestDate) {
    return { ok: false, message: 'A liquidação não pode ser anterior à solicitação.' };
  }
  const amount = parseAmount(form.amount);
  if (amount === null || amount <= 0) {
    return { ok: false, message: 'Informe o valor em R$, maior que zero.' };
  }
  let quotas: number | null = null;
  if (form.quotas.trim()) {
    quotas = parseAmount(form.quotas);
    if (quotas === null || quotas <= 0) {
      return { ok: false, message: 'As cotas, se informadas, são um número maior que zero.' };
    }
  }
  const offering = form.offering.trim();
  if (rules.oferta_obrigatoria && !offering) {
    return { ok: false, message: 'Identifique a oferta (por exemplo, "5ª emissão").' };
  }
  return {
    ok: true,
    body: {
      classe_id: form.classId,
      tipo: kind,
      data_liquidacao: form.settlementDate,
      data_solicitacao: form.requestDate || null,
      valor: amount,
      cotas: quotas,
      oferta: rules.oferta_obrigatoria ? offering : null,
      identificacao: form.label.trim() || null,
      nota: form.note.trim() || null,
    },
  };
}

export type CorrectionBuild = { ok: true; body: CorrectInput } | { ok: false; message: string };

/**
 * A correção a partir do formulário: as mesmas conferências de lançar, mais o motivo. Vai o
 * lançamento inteiro como está no formulário; a API vê o que mudou e recusa se nada mudou.
 */
export function buildCorrectionBody(
  kind: 'aporte' | 'resgate',
  form: FlowForm,
  rules: FundFlows['aceita'],
  today: string,
  reason: string
): CorrectionBuild {
  const built = buildFlowBody(kind, form, rules, today);
  if (!built.ok) return built;
  const motivo = reason.trim();
  if (motivo.length < 5) {
    return { ok: false, message: 'Diga o motivo da correção (pelo menos 5 caracteres).' };
  }
  const { tipo: _tipo, ...rest } = built.body;
  return { ok: true, body: { ...rest, motivo } };
}

export type FlowStatus = 'ativo' | 'a_liquidar' | 'corrigido' | 'excluido';

export const FLOW_STATUS_LABELS: Record<FlowStatus, string> = {
  ativo: 'Ativo',
  a_liquidar: 'A liquidar',
  corrigido: 'Corrigido',
  excluido: 'Excluído',
};

/** A situação do lançamento, pelo que o servidor marcou. */
export function flowStatus(flow: CapitalFlow): FlowStatus {
  if (flow.anulado_em) return flow.corrigido_por_id ? 'corrigido' : 'excluido';
  return flow.futuro ? 'a_liquidar' : 'ativo';
}

/** O motivo da exclusão ou da correção, sem o prefixo que a API põe na correção. */
export const annulMotive = (flow: CapitalFlow): string | null =>
  flow.motivo_da_anulacao?.replace(/^Corrigido: /, '') ?? null;

export interface FlowTotals {
  inflows: number;
  outflows: number;
  net: number;
  count: number;
}

const cents = (value: number) => Math.round(value * 100) / 100;

/** Os totais dos lançamentos vigentes (os anulados ficam de fora). */
export function flowTotals(flows: readonly CapitalFlow[]): FlowTotals {
  let inflows = 0;
  let outflows = 0;
  let count = 0;
  for (const flow of flows) {
    if (flow.anulado_em) continue;
    count += 1;
    if (flow.tipo === 'aporte') inflows += flow.valor;
    else if (flow.tipo === 'resgate') outflows += flow.valor;
  }
  return {
    inflows: cents(inflows),
    outflows: cents(outflows),
    net: cents(inflows - outflows),
    count,
  };
}

export interface SplitFlows {
  /** Já liquidados (liquidação até hoje), do mais novo para o mais antigo. */
  settled: CapitalFlow[];
  /** A liquidar (liquidação depois de hoje), da liquidação mais próxima para a mais distante. */
  upcoming: CapitalFlow[];
}

/** Separa o passado do futuro pelo que o servidor marcou (`futuro`); a tela não compara datas. */
export function splitFlows(flows: readonly CapitalFlow[]): SplitFlows {
  return {
    settled: flows.filter((flow) => !flow.futuro),
    upcoming: flows
      .filter((flow) => flow.futuro)
      .sort((a, b) => a.data_liquidacao.localeCompare(b.data_liquidacao)),
  };
}

/** O recorte dos realizados: por quanto tempo, que tipo e se os excluídos aparecem. */
export type PeriodFilter = '30d' | '90d' | 'ano' | 'tudo';
export type KindFilter = 'todos' | 'aporte' | 'resgate';
export interface HistoryFilter {
  period: PeriodFilter;
  kind: KindFilter;
  withRemoved: boolean;
}

/** O padrão: os últimos 30 dias, de todos os tipos, só o que está vigente. */
export const DEFAULT_HISTORY_FILTER: HistoryFilter = {
  period: '30d',
  kind: 'todos',
  withRemoved: false,
};

export const PERIOD_LABELS: Record<PeriodFilter, string> = {
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  ano: 'No ano',
  tudo: 'Tudo',
};

/** O primeiro dia (AAAA-MM-DD) que o período alcança, ou null quando é tudo. */
export function periodStart(period: PeriodFilter, today: string): string | null {
  if (period === 'tudo') return null;
  if (period === 'ano') return `${today.slice(0, 4)}-01-01`;
  const days = period === '30d' ? 30 : 90;
  const start = new Date(`${today}T00:00:00.000Z`);
  start.setUTCDate(start.getUTCDate() - days);
  return start.toISOString().slice(0, 10);
}

/**
 * Recorta os lançamentos já liquidados para a tabela não crescer sem fim: só o período, o tipo e,
 * se pedido, os excluídos. É filtro de leitura: os totais da faixa seguem somando tudo.
 */
export function filterHistory(
  flows: readonly CapitalFlow[],
  filter: HistoryFilter,
  today: string
): CapitalFlow[] {
  const start = periodStart(filter.period, today);
  return flows.filter(
    (flow) =>
      (start === null || flow.data_liquidacao >= start) &&
      (filter.kind === 'todos' || flow.tipo === filter.kind) &&
      (filter.withRemoved || !flow.anulado_em)
  );
}

/** As subclasses em que se pode lançar: as que não foram encerradas. */
export const activeClasses = (fund: FundFlows) => fund.classes.filter((c) => !c.encerrada_em);

export const CONDOMINIUM_LABELS = { aberto: 'Fundo aberto', fechado: 'Fundo fechado' } as const;

/** O que o fundo capta, em uma frase, para a pessoa saber o que pode lançar. */
export function rulesText(condominium: FundFlows['fundo']['condominio']): string {
  if (condominium === 'fechado') {
    return 'Fundo fechado: só nova oferta capta. Lance o aporte com a oferta identificada; não há resgate (a devolução do capital é amortização).';
  }
  if (condominium === 'aberto') {
    return 'Fundo aberto: lance a aplicação (aporte) e o resgate de cotistas, com a data de solicitação e a de liquidação. O que liquida no futuro fica em A liquidar.';
  }
  return 'Este fundo ainda não está classificado como aberto ou fechado, e é o condomínio que define o que capta.';
}
