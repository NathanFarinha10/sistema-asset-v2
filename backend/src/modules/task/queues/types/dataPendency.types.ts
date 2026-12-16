/**
 * Pendências de dados (Atividades › Pendências de dados; ADR 0007; AGENTS.md, regra de dado
 * 7): o que não fechou no dado vira item de fila com dono, nunca erro na tela nem dado errado
 * em silêncio.
 *
 * Este catálogo cobre o que as cargas do cadastro já encontram. A ingestão e a
 * reconciliação acrescentam os seus tipos (sem par, leiaute desconhecido, quebra).
 */

/** Sobre o que é a pendência: a entidade que precisa ser corrigida ou decidida. */
export const SUBJECT_TYPES = [
  'instrumento',
  'fundo',
  'classe',
  'emissor',
  'proposta_de_uniao',
  'arquivo',
  'carteira',
  'operacao',
] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number];

export interface PendencyKindSpec {
  /** O que a pessoa lê na fila. */
  label: string;
  subjectType: SubjectType;
  /** Onde se resolve: a página (ou o fluxo) que a ação "Resolver" abre. */
  resolvedAt: string;
  /** Família da pendência, para agrupar a fila e escolher a área dona. */
  family: 'cadastro' | 'ingestao' | 'reconciliacao';
}

/** Os tipos que as cargas do cadastro produzem. */
export const PENDENCY_KINDS = {
  cota_sem_cnpj: {
    label: 'Cota de fundo sem CNPJ',
    subjectType: 'instrumento',
    resolvedAt: '/cadastro/instrumentos',
    family: 'cadastro',
  },
  isin_suspeito_descartado: {
    label: 'ISIN suspeito descartado',
    subjectType: 'instrumento',
    resolvedAt: '/cadastro/instrumentos',
    family: 'cadastro',
  },
  conflito_de_identificador: {
    label: 'Identificador com dois donos',
    subjectType: 'instrumento',
    resolvedAt: '/cadastro/instrumentos',
    family: 'cadastro',
  },
  conflito_de_emissor: {
    label: 'CNPJ de emissor diferente entre fontes',
    subjectType: 'instrumento',
    resolvedAt: '/cadastro/instrumentos',
    family: 'cadastro',
  },
  uniao_a_decidir: {
    label: 'União de cadastros a decidir',
    subjectType: 'proposta_de_uniao',
    resolvedAt: '/cadastro/instrumentos',
    family: 'cadastro',
  },
  emissor_sem_nome: {
    label: 'Emissor sem nome',
    subjectType: 'emissor',
    // Nenhuma tela edita o emissor desde 11/12/2026 (saiu Ativos › Emissores, e o Cadastro já não
    // tinha a página): o link leva à lista de Ativos até a edição voltar a ter casa.
    resolvedAt: '/operacao/ativos',
    family: 'cadastro',
  },
  gestora_pelo_nome: {
    label: 'Gestora achada pelo nome, a confirmar',
    subjectType: 'fundo',
    resolvedAt: '/cadastro/fundos',
    family: 'cadastro',
  },
  fundo_sem_gestora: {
    label: 'Fundo sem gestora',
    subjectType: 'fundo',
    resolvedAt: '/cadastro/fundos',
    family: 'cadastro',
  },
  taxas_a_confirmar: {
    label: 'Taxas do fundo a confirmar',
    subjectType: 'fundo',
    resolvedAt: '/cadastro/fundos',
    family: 'cadastro',
  },
  classe_com_isin_de_preenchimento: {
    label: 'Subclasse com ISIN de preenchimento',
    subjectType: 'fundo',
    resolvedAt: '/cadastro/fundos',
    family: 'cadastro',
  },
  tipo_de_classe_sugerido: {
    label: 'Tipo de subclasse a confirmar',
    subjectType: 'classe',
    resolvedAt: '/cadastro/fundos',
    family: 'cadastro',
  },
  // Ingestão (pacote ingestao-xml-anbima). Resolvido, o mesmo bruto é reprocessado.
  arquivo_recusado: {
    label: 'Arquivo recusado pelo leitor',
    subjectType: 'arquivo',
    resolvedAt: '/operacao/backoffice/ingestao',
    family: 'ingestao',
  },
  leitura_com_erro: {
    label: 'Carteira com erro de leitura',
    subjectType: 'carteira',
    resolvedAt: '/operacao/backoffice/ingestao',
    family: 'ingestao',
  },
  leiaute_a_atualizar: {
    label: 'Campo fora do leiaute conhecido',
    subjectType: 'arquivo',
    resolvedAt: '/operacao/backoffice/ingestao',
    family: 'ingestao',
  },
  fundo_sem_cadastro: {
    label: 'Fundo do arquivo sem cadastro',
    subjectType: 'fundo',
    resolvedAt: '/cadastro/fundos',
    family: 'ingestao',
  },
  classe_nao_casada: {
    label: 'Subclasse do arquivo sem casamento',
    subjectType: 'fundo',
    resolvedAt: '/cadastro/fundos',
    family: 'ingestao',
  },
  linha_sem_par: {
    label: 'Papel do arquivo sem cadastro',
    subjectType: 'carteira',
    resolvedAt: '/cadastro/instrumentos',
    family: 'ingestao',
  },
  linha_em_conflito: {
    label: 'Papel do arquivo com dois cadastros',
    subjectType: 'carteira',
    resolvedAt: '/cadastro/instrumentos',
    family: 'ingestao',
  },
} as const satisfies Record<string, PendencyKindSpec>;

export type PendencyKind = keyof typeof PENDENCY_KINDS;
