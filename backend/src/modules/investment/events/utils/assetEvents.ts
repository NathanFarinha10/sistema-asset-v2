/**
 * Eventos de ativos (Operação › Backoffice › Eventos, fase B; decisões do usuário de
 * 15/11/2026). Função pura: confere o evento antes de pedir e de novo antes de aprovar. O
 * sistema anterior não tinha evento de ativo (pacote atividades): é construção nova.
 *
 * O evento é só o registro aprovado (rendimento, juros, amortização ou vencimento, com data com,
 * data de pagamento e valor por unidade). Nada é lançado em carteira nem em caixa: o livro de
 * transações saiu do sistema em 14/12/2026, e a carteira do fundo é a do XML do administrador. O
 * preço do ativo na carteira já cai depois do evento; nada se infere da queda (regra de dado 8):
 * o evento é registrado e aprovado.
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

export type DraftCheck = { ok: true } | { ok: false; code: string; message: string };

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
        'A data com ainda não chegou: lance o evento a partir dela, quando a posição do dia já está na carteira.',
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
