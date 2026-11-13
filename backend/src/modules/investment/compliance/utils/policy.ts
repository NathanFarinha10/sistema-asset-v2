import { COMPLIANCE_ENGINE_VERSION } from '@shared/domain/complianceRules';

/**
 * O que o enquadramento declara em vez de deduzir (pacote controle; decisões do usuário de
 * 13/11/2026).
 */
export const COMPLIANCE_METHOD_VERSION = COMPLIANCE_ENGINE_VERSION;

/** Os perfis das regras-modelo. FIAGRO e FIP são perfis próprios (no sistema anterior caíam em FII e OUTRO). */
export const PROFILES = ['FII', 'FIDC', 'FIM', 'FIP', 'FIAGRO', 'outro'] as const;
export type Profile = (typeof PROFILES)[number];
export const PROFILE_LABELS: Record<Profile, string> = {
  FII: 'FII',
  FIDC: 'FIDC',
  FIM: 'Multimercado',
  FIP: 'FIP',
  FIAGRO: 'FIAGRO',
  outro: 'Outro',
};

/**
 * O perfil sugerido pelo tipo ANBIMA da ficha do fundo (não o da carteira, que na memória de
 * cálculo vem vazio: armadilha 5). É o que vale enquanto ninguém configurar o fundo; o tipo que
 * não está na tabela cai em "outro", e a tela diz que o perfil é sugerido. O tipo 374 não
 * separa FIAGRO de FII (o HGI ATIV e o HGAG11 têm o mesmo código): FIAGRO e FIP só entram por
 * configuração.
 */
export function profileOfType(anbimaTypeCode: string | null): Profile {
  if (anbimaTypeCode === '348') return 'FIDC';
  if (anbimaTypeCode === '1353' || anbimaTypeCode === '374') return 'FII';
  if (anbimaTypeCode === '331') return 'FIM';
  return 'outro';
}

/**
 * A base da avaliação: cada classe com a sua carteira, ou o fundo inteiro (a carteira de todas
 * as classes sobre a soma do PL delas), para o fundo em que o arquivo de uma classe traz a
 * carteira de todas (FII HIGH: a Subordinada dava 419,6% por ativo sobre o PL só dela).
 */
export const BASES = ['classe', 'fundo'] as const;
export type Basis = (typeof BASES)[number];
export const BASIS_LABELS: Record<Basis, string> = {
  classe: 'Cada classe',
  fundo: 'Fundo inteiro',
};

export const BREACH_STATUSES = ['aberto', 'excecao', 'resolvido'] as const;
export type BreachStatus = (typeof BREACH_STATUSES)[number];
export const BREACH_STATUS_LABELS: Record<BreachStatus, string> = {
  aberto: 'Aberto',
  excecao: 'Com exceção',
  resolvido: 'Resolvido',
};

/**
 * Os segmentos em que um ativo tem de ter emissor para a regra de emissor enxergá-lo. Imóvel e
 * caixa não têm emissor; título público é do Tesouro; a cota de fundo é o seu próprio emissor.
 */
export const ISSUER_REQUIRED_SEGMENTS = ['credito_privado', 'renda_variavel'];

/** As categorias do cadastro em que o emissor gravado é a securitizadora, não o devedor. */
export const SECURITIZED_CATEGORIES = ['cri', 'cra'];

/** Acima disto, a carteira lida é maior que o PL da base: aviso de base incompleta. */
export const OVERSIZE_PCT = 105;

/** Prazo da pendência do rompimento, em dias úteis. */
export const DUE_BUSINESS_DAYS = { bloqueante: 1, alerta: 5 } as const;

export const QUEUE_ORIGIN = 'enquadramento';
