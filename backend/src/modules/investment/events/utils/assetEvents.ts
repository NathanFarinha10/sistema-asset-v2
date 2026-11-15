/**
 * Eventos de ativos (Operação › Backoffice › Eventos, fase B; decisões do usuário de
 * 15/11/2026). Função pura: do evento e da posição de um livro na data com aos lançamentos.
 * O sistema anterior não tinha evento de ativo (pacote atividades): é construção nova.
 *
 * - **Quem recebe é quem tem o ativo no fim da data com.** A data ex é o dia útil seguinte.
 * - **Rendimento e juros** são receita: a receber na data ex, caixa no pagamento (pagamento até
 *   a data ex vira um lançamento só, direto no caixa). A quantidade não muda.
 * - **Amortização** devolve parte do principal: o mesmo caixa, e o custo do ativo cai pelo valor
 *   recebido, até o custo que o livro tem (a quantidade não muda).
 * - **Vencimento** encerra a posição na data do vencimento: o ativo sai pela quantidade e pelo
 *   custo, e o valor de resgate fica a receber até o pagamento.
 *
 * O preço do ativo na carteira já cai depois do evento; o livro não infere nada da queda (regra
 * de dado 8): o evento é registrado e aprovado.
 */

export const ASSET_EVENT_METHOD_VERSION = '1.0.0';

export const ASSET_EVENT_KINDS = ['rendimento', 'juros', 'amortizacao', 'vencimento'] as const;
export type AssetEventKind = (typeof ASSET_EVENT_KINDS)[number];

export const ASSET_EVENT_KIND_LABELS: Record<AssetEventKind, string> = {
  rendimento: 'Rendimento',
  juros: 'Juros',
  amortizacao: 'Amortização',
  vencimento: 'Vencimento',
};

export interface AssetEventDraft {
  instrumentId: string;
  kind: AssetEventKind;
  recordDate: string;
  paymentDate: string;
  perUnit: number;
}

/** O que o livro de uma classe tem do ativo no fim da data com. */
export interface Holding {
  classId: string;
  fundId: string;
  quantity: number;
  cost: number;
}

/** As pernas e os lançamentos no formato do livro (ADR 0003), sem importar o módulo dele. */
export interface EventLeg {
  account: 'ativo' | 'caixa' | 'a_receber';
  instrumentId?: string | null;
  quantity?: number | null;
  amount: number;
  note?: string | null;
}
export interface EventEntry {
  kind: 'evento' | 'liquidacao';
  tradeDate: string;
  settlementDate: string | null;
  description: string;
  legs: EventLeg[];
}

export type DraftCheck = { ok: true } | { ok: false; code: string; message: string };

const EPSILON = 1e-9;
const round2 = (value: number) => Math.round(value * 100) / 100;
const br = (iso: string) => iso.split('-').reverse().join('/');

/** Confere o evento antes de pedir e de novo antes de lançar. */
export function checkAssetDraft(
  draft: AssetEventDraft,
  existing: { kind: string; recordDate: string; annulledAt: unknown }[],
  today: string,
): DraftCheck {
  if (!ASSET_EVENT_KINDS.includes(draft.kind)) {
    return { ok: false, code: 'TIPO_INVALIDO', message: 'Tipo de evento inválido.' };
  }
  if (!(draft.perUnit > 0) || !Number.isFinite(draft.perUnit)) {
    return {
      ok: false,
      code: 'VALOR_INVALIDO',
      message: 'O valor por unidade tem de ser positivo.',
    };
  }
  if (draft.recordDate > today) {
    return {
      ok: false,
      code: 'DATA_COM_FUTURA',
      message:
        'A data com ainda não chegou: lance o evento a partir dela, quando a posição do dia já está no livro.',
    };
  }
  if (draft.paymentDate < draft.recordDate) {
    return {
      ok: false,
      code: 'PAGAMENTO_ANTES_DA_DATA_COM',
      message: 'O pagamento não pode ser antes da data com.',
    };
  }
  const active = existing.filter((e) => !e.annulledAt);
  if (active.some((e) => e.kind === draft.kind && e.recordDate === draft.recordDate)) {
    return {
      ok: false,
      code: 'EVENTO_REPETIDO',
      message: `Já existe ${ASSET_EVENT_KIND_LABELS[draft.kind].toLowerCase()} deste ativo com data com em ${br(draft.recordDate)}.`,
    };
  }
  if (draft.kind !== 'vencimento' && active.some((e) => e.kind === 'vencimento')) {
    const maturity = active.find((e) => e.kind === 'vencimento');
    if (maturity && draft.recordDate > maturity.recordDate) {
      return {
        ok: false,
        code: 'ATIVO_VENCIDO',
        message: `O ativo venceu em ${br(maturity.recordDate)}: não há evento depois disso.`,
      };
    }
  }
  if (draft.kind === 'vencimento' && active.some((e) => e.kind === 'vencimento')) {
    return {
      ok: false,
      code: 'VENCIMENTO_REPETIDO',
      message: 'O ativo já tem vencimento lançado. Anule o anterior para lançar outro.',
    };
  }
  return { ok: true };
}

/**
 * Os lançamentos de um livro que tinha o ativo na data com. `exDate` é o dia útil seguinte à
 * data com (quem chama usa o calendário). Livro sem o ativo, ou vendido, não recebe nada.
 */
export function entriesForHolding(
  draft: AssetEventDraft,
  holding: Holding,
  exDate: string,
  instrumentName: string,
): { amount: number; entries: EventEntry[] } {
  if (holding.quantity <= EPSILON) return { amount: 0, entries: [] };
  const amount = round2(holding.quantity * draft.perUnit);
  const label =
    draft.kind === 'vencimento'
      ? `Vencimento de ${instrumentName} em ${br(draft.recordDate)}`
      : `${ASSET_EVENT_KIND_LABELS[draft.kind]} de ${instrumentName} (data com ${br(draft.recordDate)})`;

  // O dia em que o direito vira dinheiro a receber: a data ex; no vencimento, o próprio dia.
  const accrual = draft.kind === 'vencimento' ? draft.recordDate : exDate;
  const direct = draft.paymentDate <= accrual;
  const entryDate = direct ? draft.paymentDate : accrual;

  const assetLeg: EventLeg[] =
    draft.kind === 'amortizacao'
      ? [
          {
            account: 'ativo',
            instrumentId: draft.instrumentId,
            quantity: 0,
            amount: -round2(Math.min(amount, Math.max(holding.cost, 0))),
            note: 'Amortização: o custo cai pelo principal devolvido.',
          },
        ]
      : draft.kind === 'vencimento'
        ? [
            {
              account: 'ativo',
              instrumentId: draft.instrumentId,
              quantity: -holding.quantity,
              amount: -round2(holding.cost),
              note: 'Vencimento: a posição sai pelo custo.',
            },
          ]
        : [];

  const entries: EventEntry[] = [
    {
      kind: 'evento',
      tradeDate: entryDate,
      settlementDate: draft.paymentDate,
      description: label,
      legs: [...assetLeg, direct ? { account: 'caixa', amount } : { account: 'a_receber', amount }],
    },
  ];
  if (!direct) {
    entries.push({
      kind: 'liquidacao',
      tradeDate: draft.paymentDate,
      settlementDate: draft.paymentDate,
      description: `Pagamento: ${label}`,
      legs: [
        { account: 'a_receber', amount: -amount },
        { account: 'caixa', amount },
      ],
    });
  }
  return { amount, entries };
}
