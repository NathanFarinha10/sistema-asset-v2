/**
 * O rascunho do Novo fundo a partir de um fundo em estruturação de Oportunidades (pedido do
 * usuário de 17/11/2026). Puro. Vem preenchido o que a estruturação já sabe: o nome, a taxa de
 * gestão da viabilidade vigente e os prestadores escolhidos entre os participantes. O CNPJ não
 * vem: ele sai da Receita, e quem cadastra o digita.
 */

/** Os papéis de participante que são prestadores na ficha do fundo. */
export const PROVIDER_ROLES = [
  'administrador',
  'custodiante',
  'auditor',
  'escriturador',
  'distribuidor',
] as const;
export type ProviderRole = (typeof PROVIDER_ROLES)[number];

export interface StructuringDraftSource {
  id: string;
  name: string;
  /** Já tem fundo no Cadastro: não há o que criar. */
  fundId: string | null;
  managementFee: number | null;
  /** Os participantes vigentes, na ordem em que entraram. */
  participants: { role: string; name: string | null; document: string | null }[];
}

export interface FundDraft {
  structuringId: string;
  name: string;
  managementFee: number | null;
  providers: Partial<Record<ProviderRole, { cnpj: string | null; name: string | null }>>;
}

const isProvider = (role: string): role is ProviderRole =>
  (PROVIDER_ROLES as readonly string[]).includes(role);

export function draftFromStructuring(source: StructuringDraftSource): FundDraft {
  const providers: FundDraft['providers'] = {};
  for (const p of source.participants) {
    if (!isProvider(p.role) || providers[p.role]) continue;
    // Só CNPJ (14 dígitos) vai para a ficha: prestador é pessoa jurídica.
    const cnpj = p.document && p.document.length === 14 ? p.document : null;
    providers[p.role] = { cnpj, name: p.name };
  }
  return {
    structuringId: source.id,
    name: source.name,
    managementFee: source.managementFee,
    providers,
  };
}
