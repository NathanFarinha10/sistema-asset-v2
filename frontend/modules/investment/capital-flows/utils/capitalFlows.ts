import type { FlowInput } from '../services/capitalFlows.service';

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
  note: string;
}

export const emptyFlowForm = (classId: string, today: string): FlowForm => ({
  classId,
  requestDate: today,
  settlementDate: today,
  amount: '',
  quotas: '',
  offering: '',
  note: '',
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
  if (!form.classId) return { ok: false, message: 'Escolha a classe.' };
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
      nota: form.note.trim() || null,
    },
  };
}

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

/** As classes em que se pode lançar: as que não foram encerradas. */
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
