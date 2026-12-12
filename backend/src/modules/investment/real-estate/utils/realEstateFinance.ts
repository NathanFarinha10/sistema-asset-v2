/**
 * A ficha financeira do imóvel (pacote real-estate-assets, seção 1.4, e pedido do usuário de
 * 12/12/2026: trazer o que o sistema anterior tinha e hoje não existe). Função pura: dos fatos do
 * imóvel deriva as premissas, as despesas recorrentes, os débitos e o fluxo a receber, e calcula as
 * métricas (valor líquido do fundo, ROI, excedente, lucro, dias em estoque, carrego mensal).
 *
 * O que muda em relação ao sistema anterior (pacote, seções 6 e 7):
 * - tudo é fato que só se acrescenta; corrigir é estornar e registrar de novo;
 * - campo vazio de um registro nunca apaga o que outro preencheu (regra de dado 3);
 * - sem preço ou sem custo o resultado é "sem dado" (`null`), nunca −100% nem lucro 0;
 * - o valor de aquisição `0` é um valor informado, não ausência (o `||` antigo o descartava);
 * - o líquido só se calcula da proposta se a comissão foi informada (o antigo assumia 0%);
 * - os custos do ROI são os lançamentos de custo realizados (Fluxo de Caixa), sem lista paralela;
 * - não existe a série "projetada" (média × 1,08).
 */

import {
  DEBT_SITUATIONS,
  LAWSUIT_KINDS,
  LAWSUIT_ROLES,
  LAWSUIT_STATUSES,
  PERIODICITIES,
  PERIODICITY_PER_YEAR,
  type DebtSituation,
  type LawsuitKind,
  type LawsuitRole,
  type LawsuitStatus,
  type Periodicity,
} from '../types/realEstate.types';
import type { Check, StoredEvent } from './realEstateFlow';
import { deriveLedger } from './realEstateLedger';

export const FINANCE_VERSION = '1.0.0';

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

const text = (data: Record<string, unknown>, key: string): string | null => {
  const value = data[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
};
const num = (data: Record<string, unknown>, key: string): number | null => {
  const value = data[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
};
const day = (data: Record<string, unknown>, key: string): string | null => {
  const value = text(data, key);
  return value !== null && isoDay.test(value) ? value : null;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Os fatos que ainda valem: sem os estornados e sem os próprios estornos. */
function live(events: StoredEvent[]): StoredEvent[] {
  const reversed = new Set(events.flatMap((e) => (e.reversesId ? [e.reversesId] : [])));
  return events.filter((e) => e.kind !== 'estorno' && !reversed.has(e.id));
}

/* ------------------------------------------ premissas ------------------------------------------ */

export const PREMISE_FIELDS = [
  'data_aquisicao',
  'valor_aquisicao',
  'valor_contabil',
  'valor_mercado',
  'preco_pedido',
  'comissao_pct',
  'valor_liquido_fundo',
  'data_estoque',
  'data_desligamento',
  'retomado',
] as const;
export type PremiseField = (typeof PREMISE_FIELDS)[number];

export interface Premises {
  acquisitionDate: string | null;
  acquisitionValue: number | null;
  bookValue: number | null;
  marketValue: number | null;
  askingPrice: number | null;
  commissionPct: number | null;
  netToFund: number | null;
  stockDate: string | null;
  exitDate: string | null;
  /** Distrato: a unidade voltou ao estoque depois de vendida. */
  retaken: boolean;
}

/**
 * As premissas hoje: para cada campo vale o último fato que o preencheu. Campo ausente num fato não
 * muda o anterior; para apagar um valor, estorna-se o fato que o pôs.
 */
export function derivePremises(events: StoredEvent[]): Premises {
  const out: Premises = {
    acquisitionDate: null,
    acquisitionValue: null,
    bookValue: null,
    marketValue: null,
    askingPrice: null,
    commissionPct: null,
    netToFund: null,
    stockDate: null,
    exitDate: null,
    retaken: false,
  };
  for (const event of live(events)) {
    if (event.kind !== 'premissas') continue;
    const d = event.data;
    out.acquisitionDate = day(d, 'data_aquisicao') ?? out.acquisitionDate;
    out.acquisitionValue = num(d, 'valor_aquisicao') ?? out.acquisitionValue;
    out.bookValue = num(d, 'valor_contabil') ?? out.bookValue;
    out.marketValue = num(d, 'valor_mercado') ?? out.marketValue;
    out.askingPrice = num(d, 'preco_pedido') ?? out.askingPrice;
    out.commissionPct = num(d, 'comissao_pct') ?? out.commissionPct;
    out.netToFund = num(d, 'valor_liquido_fundo') ?? out.netToFund;
    out.stockDate = day(d, 'data_estoque') ?? out.stockDate;
    out.exitDate = day(d, 'data_desligamento') ?? out.exitDate;
    if (typeof d.retomado === 'boolean') out.retaken = d.retomado;
  }
  return out;
}

/** Confere as premissas antes de virarem fato: ao menos um campo, valores e datas coerentes. */
export function checkPremises(data: Record<string, unknown>, today: string): Check {
  const given = PREMISE_FIELDS.filter((f) => data[f] !== undefined && data[f] !== null);
  if (given.length === 0) {
    return { ok: false, code: 'PREMISSA_VAZIA', message: 'Informe ao menos uma premissa.' };
  }
  for (const field of ['valor_aquisicao', 'valor_contabil', 'valor_mercado', 'preco_pedido']) {
    const value = data[field];
    if (value !== undefined && value !== null && !(typeof value === 'number' && value >= 0)) {
      return { ok: false, code: 'VALOR_INVALIDO', message: 'Os valores não podem ser negativos.' };
    }
  }
  const pct = data.comissao_pct;
  if (pct !== undefined && pct !== null && !(typeof pct === 'number' && pct >= 0 && pct <= 100)) {
    return { ok: false, code: 'COMISSAO_INVALIDA', message: 'A comissão vai de 0 a 100%.' };
  }
  for (const field of ['data_aquisicao', 'data_estoque', 'data_desligamento']) {
    const value = data[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string' || !isoDay.test(value) || value > today) {
      return {
        ok: false,
        code: 'DATA_INVALIDA',
        message: 'As datas não podem ser futuras.',
      };
    }
  }
  return { ok: true };
}

/* ------------------------------------ despesas recorrentes ------------------------------------ */

export interface RecurringExpense {
  eventId: string;
  description: string;
  amount: number;
  periodicity: Periodicity;
  /** Só o que o fundo paga entra no carrego: água e energia de imóvel alugado são do inquilino. */
  paidByFund: boolean;
  /** Valor por mês: anual ÷ 12, trimestral ÷ 3… */
  monthly: number;
}

export const monthlyAmount = (amount: number, periodicity: Periodicity) =>
  round2((amount * PERIODICITY_PER_YEAR[periodicity]) / 12);

export function deriveRecurring(events: StoredEvent[]): RecurringExpense[] {
  return live(events).flatMap((event) => {
    if (event.kind !== 'despesa_recorrente') return [];
    const description = text(event.data, 'descricao');
    const amount = num(event.data, 'valor');
    const periodicity = text(event.data, 'periodicidade') as Periodicity | null;
    if (!description || amount === null || !periodicity || !PERIODICITIES.includes(periodicity)) {
      return [];
    }
    return [
      {
        eventId: event.id,
        description,
        amount,
        periodicity,
        paidByFund: event.data.pago_pelo_fundo !== false,
        monthly: monthlyAmount(amount, periodicity),
      },
    ];
  });
}

export function checkRecurring(input: {
  description: string;
  amount: number;
  periodicity: string;
}): Check {
  if (input.description.trim() === '') {
    return { ok: false, code: 'DESCRICAO_OBRIGATORIA', message: 'Descreva a despesa.' };
  }
  if (!Number.isFinite(input.amount) || !(input.amount > 0)) {
    return { ok: false, code: 'VALOR_INVALIDO', message: 'O valor tem de ser maior que zero.' };
  }
  if (!PERIODICITIES.includes(input.periodicity as Periodicity)) {
    return {
      ok: false,
      code: 'PERIODICIDADE_INVALIDA',
      message: 'A periodicidade é mensal, bimestral, trimestral, semestral ou anual.',
    };
  }
  return { ok: true };
}

/* ----------------------------------------------- débitos ----------------------------------------------- */

export interface Debt {
  eventId: string;
  description: string;
  amount: number;
  situation: DebtSituation;
  dueDate: string | null;
  /** Quando a situação mudou pela última vez (ou o registro do débito). */
  since: string | null;
}

export function deriveDebts(events: StoredEvent[]): Debt[] {
  const alive = live(events);
  const debts = new Map<string, Debt>();
  for (const event of alive) {
    if (event.kind !== 'debito') continue;
    const description = text(event.data, 'descricao');
    const amount = num(event.data, 'valor');
    const situation = text(event.data, 'situacao') as DebtSituation | null;
    if (!description || amount === null || !situation || !DEBT_SITUATIONS.includes(situation)) {
      continue;
    }
    debts.set(event.id, {
      eventId: event.id,
      description,
      amount,
      situation,
      dueDate: day(event.data, 'vencimento'),
      since: event.occurredOn,
    });
  }
  for (const event of alive) {
    if (event.kind !== 'debito_situacao') continue;
    const debt = debts.get(text(event.data, 'debito_id') ?? '');
    const situation = text(event.data, 'situacao') as DebtSituation | null;
    if (debt && situation && DEBT_SITUATIONS.includes(situation)) {
      debt.situation = situation;
      debt.since = event.occurredOn ?? debt.since;
    }
  }
  return [...debts.values()];
}

export function checkDebt(input: {
  description: string;
  amount: number;
  situation: string;
}): Check {
  if (input.description.trim() === '') {
    return { ok: false, code: 'DESCRICAO_OBRIGATORIA', message: 'Descreva o débito.' };
  }
  if (!Number.isFinite(input.amount) || !(input.amount > 0)) {
    return { ok: false, code: 'VALOR_INVALIDO', message: 'O valor tem de ser maior que zero.' };
  }
  if (!DEBT_SITUATIONS.includes(input.situation as DebtSituation)) {
    return { ok: false, code: 'SITUACAO_INVALIDA', message: 'Situação de débito desconhecida.' };
  }
  return { ok: true };
}

/** Trocar a situação: o débito tem de existir e a situação tem de mudar. */
export function checkDebtSituation(debts: Debt[], debtId: string, situation: string): Check {
  const debt = debts.find((d) => d.eventId === debtId);
  if (!debt) return { ok: false, code: 'DEBITO_NAO_ENCONTRADO', message: 'Débito não encontrado.' };
  if (!DEBT_SITUATIONS.includes(situation as DebtSituation)) {
    return { ok: false, code: 'SITUACAO_INVALIDA', message: 'Situação de débito desconhecida.' };
  }
  if (debt.situation === situation) {
    return { ok: false, code: 'SEM_MUDANCA', message: 'O débito já está nessa situação.' };
  }
  return { ok: true };
}

/* ---------------------------------------- fluxo a receber ---------------------------------------- */

/** Meses entre uma parcela e a seguinte, por periodicidade (financiamento é mensal; há anuais). */
export const INTERVAL_MONTHS: Record<Periodicity, number> = {
  mensal: 1,
  bimestral: 2,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

export const MAX_INSTALLMENTS = 600;

/**
 * Um plano de parcelas: uma ou várias de mesmo valor, de uma vez só (financiamento, entrada
 * parcelada). É um único fato, para a linha do tempo não se encher de parcelas e para o estorno
 * desfazer o plano inteiro; as datas saem do primeiro vencimento e do intervalo.
 */
export interface InstallmentPlan {
  eventId: string;
  description: string;
  /** Valor de cada parcela. */
  amount: number;
  count: number;
  periodicity: Periodicity;
  firstDue: string;
  lastDue: string;
  /** Σ das parcelas do plano. */
  total: number;
}

/** Soma meses a uma data AAAA-MM-DD; o dia que não existe no mês cai no último dia dele. */
export function addMonths(iso: string, months: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const index = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(
    Math.min(day, lastDay),
  ).padStart(2, '0')}`;
}

/** Os vencimentos do plano, um por parcela. */
export function planDueDates(plan: Pick<InstallmentPlan, 'firstDue' | 'count' | 'periodicity'>) {
  return Array.from({ length: plan.count }, (_, i) =>
    addMonths(plan.firstDue, i * INTERVAL_MONTHS[plan.periodicity]),
  );
}

export function deriveInstallments(events: StoredEvent[]): InstallmentPlan[] {
  return live(events)
    .flatMap((event) => {
      if (event.kind !== 'parcela') return [];
      const amount = num(event.data, 'valor');
      const firstDue = event.occurredOn;
      if (amount === null || !firstDue) return [];
      const count = Math.max(1, Math.trunc(num(event.data, 'quantidade') ?? 1));
      const raw = text(event.data, 'periodicidade') as Periodicity | null;
      const periodicity = raw && PERIODICITIES.includes(raw) ? raw : 'mensal';
      const plan = { firstDue, count, periodicity };
      return [
        {
          eventId: event.id,
          description: text(event.data, 'descricao') ?? 'Parcelas',
          amount,
          count,
          periodicity,
          firstDue,
          lastDue: planDueDates(plan)[count - 1],
          total: round2(amount * count),
        },
      ];
    })
    .sort((a, b) => a.firstDue.localeCompare(b.firstDue));
}

export function checkInstallment(input: {
  amount: number;
  dueDate: string;
  count: number;
  periodicity: string;
}): Check {
  if (!Number.isFinite(input.amount) || !(input.amount > 0)) {
    return { ok: false, code: 'VALOR_INVALIDO', message: 'O valor tem de ser maior que zero.' };
  }
  if (!isoDay.test(input.dueDate)) {
    return { ok: false, code: 'DATA_INVALIDA', message: 'Informe o vencimento.' };
  }
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > MAX_INSTALLMENTS) {
    return {
      ok: false,
      code: 'QUANTIDADE_INVALIDA',
      message: `A quantidade de parcelas vai de 1 a ${MAX_INSTALLMENTS}.`,
    };
  }
  if (!PERIODICITIES.includes(input.periodicity as Periodicity)) {
    return {
      ok: false,
      code: 'PERIODICIDADE_INVALIDA',
      message: 'A periodicidade é mensal, bimestral, trimestral, semestral ou anual.',
    };
  }
  return { ok: true };
}

/* ------------------------------------------ demandas judiciais ------------------------------------------ */

export interface Lawsuit {
  eventId: string;
  kind: LawsuitKind;
  /** Número do processo (CNJ), se houver. */
  number: string | null;
  court: string | null;
  /** O lado do fundo na demanda. */
  role: LawsuitRole;
  /** Valor da causa. */
  claimValue: number | null;
  status: LawsuitStatus;
  description: string;
  filedOn: string | null;
  /** Quando a situação mudou pela última vez (ou o registro da demanda). */
  since: string | null;
}

export function deriveLawsuits(events: StoredEvent[]): Lawsuit[] {
  const alive = live(events);
  const lawsuits = new Map<string, Lawsuit>();
  for (const event of alive) {
    if (event.kind !== 'demanda_judicial') continue;
    const kind = text(event.data, 'tipo') as LawsuitKind | null;
    const role = text(event.data, 'papel') as LawsuitRole | null;
    const status = text(event.data, 'situacao') as LawsuitStatus | null;
    const description = text(event.data, 'descricao');
    if (
      !kind ||
      !LAWSUIT_KINDS.includes(kind) ||
      !role ||
      !LAWSUIT_ROLES.includes(role) ||
      !status ||
      !LAWSUIT_STATUSES.includes(status) ||
      !description
    ) {
      continue;
    }
    lawsuits.set(event.id, {
      eventId: event.id,
      kind,
      number: text(event.data, 'numero'),
      court: text(event.data, 'vara'),
      role,
      claimValue: num(event.data, 'valor_da_causa'),
      status,
      description,
      filedOn: event.occurredOn,
      since: event.occurredOn,
    });
  }
  for (const event of alive) {
    if (event.kind !== 'demanda_situacao') continue;
    const lawsuit = lawsuits.get(text(event.data, 'demanda_id') ?? '');
    const status = text(event.data, 'situacao') as LawsuitStatus | null;
    if (lawsuit && status && LAWSUIT_STATUSES.includes(status)) {
      lawsuit.status = status;
      lawsuit.since = event.occurredOn ?? lawsuit.since;
    }
  }
  return [...lawsuits.values()];
}

export function checkLawsuit(
  input: {
    kind: string;
    role: string;
    status: string;
    description: string;
    claimValue: number | null;
    filedOn: string | null;
  },
  today: string,
): Check {
  if (!LAWSUIT_KINDS.includes(input.kind as LawsuitKind)) {
    return { ok: false, code: 'TIPO_INVALIDO', message: 'Tipo de demanda desconhecido.' };
  }
  if (!LAWSUIT_ROLES.includes(input.role as LawsuitRole)) {
    return { ok: false, code: 'PAPEL_INVALIDO', message: 'O fundo é autor, réu ou terceiro.' };
  }
  if (!LAWSUIT_STATUSES.includes(input.status as LawsuitStatus)) {
    return { ok: false, code: 'SITUACAO_INVALIDA', message: 'Situação de demanda desconhecida.' };
  }
  if (input.description.trim() === '') {
    return { ok: false, code: 'DESCRICAO_OBRIGATORIA', message: 'Descreva a demanda.' };
  }
  if (input.claimValue !== null && !(input.claimValue >= 0)) {
    return {
      ok: false,
      code: 'VALOR_INVALIDO',
      message: 'O valor da causa não pode ser negativo.',
    };
  }
  if (input.filedOn !== null && (!isoDay.test(input.filedOn) || input.filedOn > today)) {
    return { ok: false, code: 'DATA_INVALIDA', message: 'A distribuição não pode ser futura.' };
  }
  return { ok: true };
}

/** Trocar a situação: a demanda tem de existir e a situação tem de mudar. */
export function checkLawsuitStatus(lawsuits: Lawsuit[], lawsuitId: string, status: string): Check {
  const lawsuit = lawsuits.find((l) => l.eventId === lawsuitId);
  if (!lawsuit) {
    return { ok: false, code: 'DEMANDA_NAO_ENCONTRADA', message: 'Demanda não encontrada.' };
  }
  if (!LAWSUIT_STATUSES.includes(status as LawsuitStatus)) {
    return { ok: false, code: 'SITUACAO_INVALIDA', message: 'Situação de demanda desconhecida.' };
  }
  if (lawsuit.status === status) {
    return { ok: false, code: 'SEM_MUDANCA', message: 'A demanda já está nessa situação.' };
  }
  return { ok: true };
}

/* ------------------------------------------- métricas ------------------------------------------- */

export interface FinanceMetrics {
  /** Informado, ou preço pedido − comissão (só com a comissão informada). */
  netToFund: number | null;
  /** O que o imóvel custou: aquisição + custos lançados. `null` sem valor de aquisição. */
  totalCost: number | null;
  /** (saída − custo) ÷ custo, em fração. `null` sem custo ou sem saída. */
  roi: number | null;
  /** Líquido do fundo − aquisição, em R$. */
  surplus: number | null;
  /** Líquido do fundo − aquisição − custos lançados. */
  projectedProfit: number | null;
  daysInStock: number | null;
  /** Σ despesas recorrentes que o fundo paga, por mês. */
  monthlyCarry: number;
  openDebts: number;
  /** Σ parcelas a receber. */
  installmentsTotal: number;
}

const toTime = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime();

export function computeMetrics(input: {
  premises: Premises;
  recurring: RecurringExpense[];
  debts: Debt[];
  installments: InstallmentPlan[];
  /** Σ dos lançamentos de custo que valem. */
  costsLaunched: number;
  /** A data da venda, se registrada. */
  saleDate: string | null;
  today: string;
}): FinanceMetrics {
  const p = input.premises;
  const netToFund =
    p.netToFund ??
    (p.askingPrice !== null && p.commissionPct !== null
      ? round2(p.askingPrice * (1 - p.commissionPct / 100))
      : null);
  const acquisition = p.acquisitionValue;
  const totalCost = acquisition === null ? null : round2(acquisition + input.costsLaunched);
  const exit = netToFund ?? p.marketValue;
  const stockEnd = input.saleDate ?? p.exitDate ?? input.today;
  return {
    netToFund,
    totalCost,
    roi:
      totalCost !== null && totalCost > 0 && exit !== null ? (exit - totalCost) / totalCost : null,
    surplus: netToFund !== null && acquisition !== null ? round2(netToFund - acquisition) : null,
    projectedProfit:
      netToFund !== null && totalCost !== null ? round2(netToFund - totalCost) : null,
    daysInStock:
      p.stockDate === null
        ? null
        : Math.max(0, Math.round((toTime(stockEnd) - toTime(p.stockDate)) / 86_400_000)),
    monthlyCarry: round2(
      input.recurring.filter((r) => r.paidByFund).reduce((sum, r) => sum + r.monthly, 0),
    ),
    openDebts: round2(
      input.debts.filter((d) => d.situation !== 'quitado').reduce((sum, d) => sum + d.amount, 0),
    ),
    installmentsTotal: round2(input.installments.reduce((sum, i) => sum + i.total, 0)),
  };
}

export interface Finance {
  premises: Premises;
  recurring: RecurringExpense[];
  debts: Debt[];
  installments: InstallmentPlan[];
  lawsuits: Lawsuit[];
  metrics: FinanceMetrics;
}

/** A ficha financeira inteira do imóvel, dos fatos. */
export function deriveFinance(
  events: StoredEvent[],
  saleDate: string | null,
  today: string,
): Finance {
  const premises = derivePremises(events);
  const recurring = deriveRecurring(events);
  const debts = deriveDebts(events);
  const installments = deriveInstallments(events);
  const lawsuits = deriveLawsuits(events);
  const costsLaunched = deriveLedger(events)
    .filter((e) => !e.reversed && e.kind === 'custo')
    .reduce((sum, e) => sum + e.amount, 0);
  return {
    premises,
    recurring,
    debts,
    installments,
    lawsuits,
    metrics: computeMetrics({
      premises,
      recurring,
      debts,
      installments,
      costsLaunched: round2(costsLaunched),
      saleDate,
      today,
    }),
  };
}
