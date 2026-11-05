/**
 * O que cada papel pode fazer (permissão por capacidade; arquitetura-alvo › Segurança). A rota
 * de escrita pede uma capacidade, e quem tem qualquer um dos papéis dela passa. Decisão do
 * usuário em 05/11/2026; o escopo por fundo e mesa entra depois.
 *
 * O frontend espelha esta tabela só para esconder botões
 * (`frontend/modules/management/auth/capabilities.ts`). A autoridade é esta.
 */
export const CAPABILITIES = {
  /** Lançar boleta no livro de transações. */
  lancar_boleta: ['Administrador', 'Backoffice'],
  /** Estornar lançamento do livro. */
  estornar_lancamento: ['Administrador', 'Backoffice'],
  /** Calcular (e gravar) a cota gerencial de um dia. */
  calcular_cota: ['Administrador', 'Backoffice', 'Gestão', 'Risco e compliance'],
  /** Enviar, conferir antes de enviar e reprocessar arquivo da ingestão. */
  enviar_arquivo: ['Administrador', 'Backoffice'],
  /** Ressincronizar as pendências da ingestão na fila. */
  sincronizar_pendencias: ['Administrador', 'Backoffice'],
} as const satisfies Record<string, readonly string[]>;

export type Capability = keyof typeof CAPABILITIES;

export const CAPABILITY_LABELS: Record<Capability, string> = {
  lancar_boleta: 'lançar boleta',
  estornar_lancamento: 'estornar lançamento',
  calcular_cota: 'calcular a cota gerencial',
  enviar_arquivo: 'enviar ou reprocessar arquivo',
  sincronizar_pendencias: 'sincronizar pendências',
};

/** Algum dos papéis da pessoa tem a capacidade. */
export function hasCapability(roles: readonly string[], capability: Capability): boolean {
  const allowed: readonly string[] = CAPABILITIES[capability];
  return roles.some((role) => allowed.includes(role));
}
