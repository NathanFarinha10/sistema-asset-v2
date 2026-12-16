/**
 * Vocabulário do cadastro de fundos e subclasses (ADR 0005; Resolução CVM 175).
 *
 * O fundo é o CNPJ; a subclasse é a unidade da carteira (pacote cadastro-mestre, regra 12) e
 * se identifica pelo ISIN da subclasse, com vigência. Subclasse ainda não existe nos dados.
 */

/** Tipo da subclasse. `unica` = fundo de classe única. */
export const CLASS_KINDS = ['unica', 'senior', 'mezanino', 'subordinada'] as const;
export type ClassKind = (typeof CLASS_KINDS)[number];

/** Ordem natural de senioridade (menor = mais sênior), como no sistema anterior. */
export const CLASS_SENIORITY_ORDER: Record<ClassKind, number> = {
  unica: 1,
  senior: 1,
  mezanino: 2,
  subordinada: 3,
};

/** Papéis de prestador que o cabeçalho da carteira traz. */
export const PROVIDER_ROLES = ['administrador', 'gestor', 'custodiante'] as const;
export type ProviderRole = (typeof PROVIDER_ROLES)[number];

/** Identificadores da subclasse: o ISIN, a chave provisória da memória e o nome em cada fonte. */
export const CLASS_IDENTIFIER_KINDS = ['isin', 'chave_provisoria', 'rotulo_fonte'] as const;
export type ClassIdentifierKind = (typeof CLASS_IDENTIFIER_KINDS)[number];
