import { apiFetch } from '@/shared/lib/api';

import {
  financeResponseSchema,
  ledgerResponseSchema,
  overviewResponseSchema,
  propertyResponseSchema,
  proposalsResponseSchema,
  type DebtSituation,
  type Finance,
  type LawsuitKind,
  type LawsuitRole,
  type LawsuitStatus,
  type Ledger,
  type LedgerKind,
  type ManualState,
  type NoteKind,
  type Periodicity,
  type PropertyDetail,
  type ProposalRow,
  type RealEstate,
} from '../schemas/realEstate.schemas';

const BASE = '/investment/real-estate';

/** Os imóveis pela carteira, com o estado comercial que os fatos dão. */
export async function getRealEstate(query: URLSearchParams): Promise<RealEstate> {
  const text = query.toString();
  const body = await apiFetch<unknown>(`${BASE}${text ? `?${text}` : ''}`, {
    fallbackError: 'Não foi possível carregar os imóveis.',
  });
  return overviewResponseSchema.parse(body);
}

export async function getProperty(id: string): Promise<PropertyDetail> {
  const body = await apiFetch<unknown>(`${BASE}/properties/${id}`, {
    fallbackError: 'Não foi possível carregar o imóvel.',
  });
  return propertyResponseSchema.parse(body);
}

/** As despesas, os custos e as receitas realizados do imóvel e o fluxo de caixa. */
export async function getLedger(id: string): Promise<Ledger> {
  const body = await apiFetch<unknown>(`${BASE}/properties/${id}/ledger`, {
    fallbackError: 'Não foi possível carregar as despesas do imóvel.',
  });
  return ledgerResponseSchema.parse(body);
}

export async function listProposals(): Promise<ProposalRow[]> {
  const body = await apiFetch<unknown>(`${BASE}/proposals`, {
    fallbackError: 'Não foi possível carregar as propostas.',
  });
  return proposalsResponseSchema.parse(body).propostas;
}

const post = (path: string, payload: unknown, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, {
    method: 'POST',
    body: JSON.stringify(payload),
    fallbackError,
  });

export interface ProposalInput {
  cliente: string;
  corretor: string | null;
  valor: number;
  forma_pagamento: string | null;
  entrada: number | null;
  parcelas: number | null;
  validade: string | null;
  nota: string | null;
}

export async function createProposal(propertyId: string, input: ProposalInput): Promise<void> {
  await post(
    `/properties/${propertyId}/proposals`,
    input,
    'Não foi possível registrar a proposta.'
  );
}

/** Avançar de etapa. Aprovar abre pedido para outra pessoa decidir; as demais etapas valem na hora. */
export async function advanceProposal(
  proposalId: string,
  etapa: 'em_analise' | 'aprovada' | 'contrato_assinado',
  nota: string | null
): Promise<{ registrado: boolean }> {
  const body = (await post(
    `/proposals/${proposalId}/advance`,
    { etapa, nota },
    'Não foi possível avançar a proposta.'
  )) as { registrado: boolean };
  return { registrado: body.registrado };
}

export async function recuseProposal(proposalId: string, motivo: string): Promise<void> {
  await post(`/proposals/${proposalId}/recuse`, { motivo }, 'Não foi possível recusar a proposta.');
}

/** Pede o registro da venda; outra pessoa aprova em Atividades › Aprovações. */
export async function requestSale(
  propertyId: string,
  input: {
    proposta_id: string | null;
    data: string | null;
    preco: number | null;
    comprador: string | null;
    nota: string | null;
    motivo: string;
  }
): Promise<void> {
  await post(
    `/properties/${propertyId}/sale`,
    input,
    'Não foi possível pedir o registro da venda.'
  );
}

export async function blockProperty(propertyId: string, justificativa: string): Promise<void> {
  await post(
    `/properties/${propertyId}/block`,
    { justificativa },
    'Não foi possível bloquear o imóvel.'
  );
}

export async function unblockProperty(propertyId: string, nota: string | null): Promise<void> {
  await post(
    `/properties/${propertyId}/unblock`,
    { nota },
    'Não foi possível desbloquear o imóvel.'
  );
}

export async function addNote(
  propertyId: string,
  texto: string,
  tipo: NoteKind = 'outro'
): Promise<void> {
  await post(
    `/properties/${propertyId}/notes`,
    { tipo, texto, data: null },
    'Não foi possível registrar a anotação.'
  );
}

/** A ficha financeira: premissas, despesas recorrentes, débitos, parcelas e as métricas. */
export async function getFinance(id: string): Promise<Finance> {
  const body = await apiFetch<unknown>(`${BASE}/properties/${id}/finance`, {
    fallbackError: 'Não foi possível carregar a ficha financeira do imóvel.',
  });
  return financeResponseSchema.parse(body);
}

/** Define o status à mão, por cima dos fatos e da carteira. O estorno do fato volta ao automático. */
export async function setPropertyStatus(
  propertyId: string,
  estado: ManualState,
  justificativa: string
): Promise<void> {
  await post(
    `/properties/${propertyId}/status`,
    { estado, justificativa },
    'Não foi possível alterar o status do imóvel.'
  );
}

export interface LeaseInput {
  inicio: string;
  inquilino: string | null;
  aluguel: number | null;
  fim_previsto: string | null;
  nota: string | null;
}

/** Registra a locação: o imóvel passa a alugado. Vale na hora. */
export async function registerLease(propertyId: string, input: LeaseInput): Promise<void> {
  await post(`/properties/${propertyId}/lease`, input, 'Não foi possível registrar a locação.');
}

export async function endLease(
  propertyId: string,
  input: { data: string; nota: string | null }
): Promise<void> {
  await post(`/properties/${propertyId}/lease/end`, input, 'Não foi possível encerrar a locação.');
}

/** Cada campo informado vale por cima do anterior; o ausente não muda. */
export async function savePremises(
  propertyId: string,
  input: Record<string, string | number | boolean>
): Promise<void> {
  await post(
    `/properties/${propertyId}/premises`,
    input,
    'Não foi possível registrar as premissas.'
  );
}

export async function addRecurringExpense(
  propertyId: string,
  input: {
    descricao: string;
    valor: number;
    periodicidade: Periodicity;
    pago_pelo_fundo: boolean;
  }
): Promise<void> {
  await post(
    `/properties/${propertyId}/recurring-expenses`,
    input,
    'Não foi possível registrar a despesa recorrente.'
  );
}

export async function addDebt(
  propertyId: string,
  input: {
    descricao: string;
    valor: number;
    situacao: DebtSituation;
    vencimento: string | null;
  }
): Promise<void> {
  await post(`/properties/${propertyId}/debts`, input, 'Não foi possível registrar o débito.');
}

export async function changeDebtSituation(
  propertyId: string,
  debtId: string,
  situacao: DebtSituation
): Promise<void> {
  await post(
    `/properties/${propertyId}/debts/${debtId}/situation`,
    { situacao },
    'Não foi possível mudar a situação do débito.'
  );
}

/** Um plano de parcelas de mesmo valor, de uma vez só: a primeira no vencimento, as demais pelo intervalo. */
export async function addInstallment(
  propertyId: string,
  input: {
    vencimento: string;
    valor: number;
    quantidade: number;
    periodicidade: Periodicity;
    descricao: string | null;
  }
): Promise<void> {
  await post(
    `/properties/${propertyId}/installments`,
    input,
    'Não foi possível registrar as parcelas.'
  );
}

export interface LawsuitInput {
  tipo: LawsuitKind;
  descricao: string;
  papel: LawsuitRole;
  situacao: LawsuitStatus;
  numero: string | null;
  vara: string | null;
  valor_da_causa: number | null;
  distribuicao: string | null;
}

export async function addLawsuit(propertyId: string, input: LawsuitInput): Promise<void> {
  await post(
    `/properties/${propertyId}/lawsuits`,
    input,
    'Não foi possível registrar a demanda judicial.'
  );
}

export async function changeLawsuitStatus(
  propertyId: string,
  lawsuitId: string,
  situacao: LawsuitStatus
): Promise<void> {
  await post(
    `/properties/${propertyId}/lawsuits/${lawsuitId}/status`,
    { situacao },
    'Não foi possível mudar a situação da demanda.'
  );
}

export interface LedgerInput {
  tipo: LedgerKind;
  categoria: string | null;
  descricao: string;
  valor: number;
  data: string;
  nota: string | null;
}

/** Lança uma despesa, um custo ou uma receita realizados; vale na hora. */
export async function addLedgerEntry(propertyId: string, input: LedgerInput): Promise<void> {
  await post(`/properties/${propertyId}/ledger`, input, 'Não foi possível registrar o lançamento.');
}

/** Estorna um fato. O da venda abre pedido de aprovação; os demais valem na hora. */
export async function reverseEvent(eventId: string, motivo: string): Promise<void> {
  await post(`/events/${eventId}/reverse`, { motivo }, 'Não foi possível estornar o fato.');
}
