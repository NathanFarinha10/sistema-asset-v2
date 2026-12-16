/**
 * As contas do fundo (pacote pagina-fundo, regra 6 e armadilha 9, com a decisão de 17/11/2026).
 * Puro: o que uma conta precisa ter, o que muda numa edição e quem perde a marca de principal.
 */

export const ACCOUNT_KINDS = [
  'bancaria',
  'liquidacao',
  'margem',
  'custodia',
  'exterior',
  'outra',
] as const;
export const ACCOUNT_TYPES = ['corrente', 'investimento', 'pagamento'] as const;

export interface AccountFields {
  /** A subclasse titular; nula = do fundo. */
  classId: string | null;
  label: string;
  kind: string;
  bankCode: string | null;
  bankName: string | null;
  branch: string | null;
  accountNumber: string | null;
  accountDigit: string | null;
  accountType: string | null;
  currency: string;
  identifier: string | null;
  primary: boolean;
  notes: string | null;
}

export type AccountPatch = Partial<AccountFields>;

export type AccountCheck = { ok: true } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): AccountCheck => ({ ok: false, code, message });

/**
 * A conta faz sentido? A conta bancária pede banco, agência e número; a conta no exterior pede o
 * identificador (IBAN ou SWIFT). A subclasse titular tem de ser do mesmo fundo.
 */
export function checkAccount(fields: AccountFields, fundClassIds: readonly string[]): AccountCheck {
  if (fields.classId && !fundClassIds.includes(fields.classId)) {
    return refuse('CLASSE_DE_OUTRO_FUNDO', 'A subclasse titular não é deste fundo.');
  }
  if (fields.kind === 'bancaria' && (!fields.bankCode || !fields.branch || !fields.accountNumber)) {
    return refuse(
      'CONTA_BANCARIA_INCOMPLETA',
      'A conta bancária precisa do banco (código COMPE), da agência e do número da conta.',
    );
  }
  if (fields.kind === 'exterior' && !fields.identifier) {
    return refuse(
      'CONTA_EXTERIOR_SEM_IDENTIFICADOR',
      'A conta no exterior precisa do IBAN ou do SWIFT.',
    );
  }
  return { ok: true };
}

/** Aplica a edição: ausente não muda; nulo limpa. Devolve os campos que mudaram. */
export function applyAccountPatch(
  current: AccountFields,
  patch: AccountPatch,
): { fields: AccountFields; changed: (keyof AccountFields)[] } {
  const fields: AccountFields = { ...current };
  const changed: (keyof AccountFields)[] = [];
  for (const key of Object.keys(patch) as (keyof AccountFields)[]) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    Object.assign(fields, { [key]: value });
    changed.push(key);
  }
  return { fields, changed };
}

/**
 * Só uma conta principal por fundo (regra 6): marcar uma tira a marca das outras abertas. Devolve
 * os ids que perdem a marca.
 */
export function primaryDemotions(
  open: readonly { id: string; primary: boolean }[],
  saving: { id: string | null; primary: boolean },
): string[] {
  if (!saving.primary) return [];
  return open.filter((a) => a.primary && a.id !== saving.id).map((a) => a.id);
}
