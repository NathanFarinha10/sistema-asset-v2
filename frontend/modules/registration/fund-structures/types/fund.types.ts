/** Vocabulário do cadastro de fundos na tela. */

export const CLASS_KIND_LABELS: Record<string, string> = {
  unica: 'Classe única',
  senior: 'Sênior',
  mezanino: 'Mezanino',
  subordinada: 'Subordinada',
};

export const KIND_SOURCE_LABELS: Record<string, string> = {
  decisao: 'Decidido no cadastro',
  classe_unica: 'Fundo de classe única',
  nome: 'Sugerido pelo nome (a confirmar)',
};

export const FUND_ISSUE_LABELS = {
  sem_gestora: 'Sem gestora',
  tipo_de_classe_sugerido: 'Tipo de subclasse a confirmar',
  sem_tipo_anbima: 'Sem tipo ANBIMA',
} as const;
export type FundIssue = keyof typeof FUND_ISSUE_LABELS;

export type FundIssueFilter = 'todos' | 'com_pendencia' | FundIssue;

export const CLASS_IDENTIFIER_LABELS: Record<string, string> = {
  isin: 'ISIN',
  chave_provisoria: 'Chave provisória',
  rotulo_fonte: 'Nome na fonte',
};

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
  sistema_anterior: 'Sistema anterior',
  'sistema_anterior (ficha do fundo)': 'Ficha do fundo (sistema anterior)',
  manual: 'Manual',
  ficha: 'Ficha do fundo',
};

/** Onde o fundo é listado (27/11/2026): bolsa, CETIP (balcão organizado), balcão e não listado. */
export const LISTING_VENUES = ['bolsa', 'balcao_organizado', 'balcao', 'nao_listado'] as const;
export const LISTING_LABELS: Record<string, string> = {
  bolsa: 'Bolsa (B3)',
  balcao_organizado: 'Balcão organizado (CETIP)',
  balcao: 'Balcão não organizado',
  nao_listado: 'Não listado',
};
/** A listagem em que o fundo tem ticker: qualquer uma, menos "não listado". */
export const isListedVenue = (venue: string) => venue !== '' && venue !== 'nao_listado';

/** Sobre o quê a taxa incide. */
export const FEE_BASES = ['patrimonial', 'mercado'] as const;
export const FEE_BASE_LABELS: Record<string, string> = {
  patrimonial: 'Cota patrimonial',
  mercado: 'Cota a mercado',
};

export const DOCUMENT_TYPES = [
  'regulamento',
  'contrato_administracao',
  'contrato_gestao',
  'contrato_custodia',
  'contrato_escrituracao',
  'contrato_distribuicao',
  'contrato_consultoria',
  'contrato_outro',
  'ata_assembleia',
  'convocacao',
  'fato_relevante',
  'comunicado_mercado',
  'aviso_cotistas',
  'informe',
  'relatorio_gerencial',
  'outro_comunicado',
  'politica',
  'parecer_auditoria',
  'laudo',
  'outro_documento',
] as const;
export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  regulamento: 'Regulamento',
  contrato_administracao: 'Contrato de administração',
  contrato_gestao: 'Contrato de gestão',
  contrato_custodia: 'Contrato de custódia',
  contrato_escrituracao: 'Contrato de escrituração',
  contrato_distribuicao: 'Contrato de distribuição',
  contrato_consultoria: 'Contrato de consultoria',
  contrato_outro: 'Outro contrato',
  ata_assembleia: 'Ata de assembleia',
  convocacao: 'Convocação de assembleia',
  fato_relevante: 'Fato relevante',
  comunicado_mercado: 'Comunicado ao mercado',
  aviso_cotistas: 'Aviso aos cotistas',
  informe: 'Informe periódico',
  relatorio_gerencial: 'Relatório gerencial',
  outro_comunicado: 'Outro comunicado',
  politica: 'Política / manual',
  parecer_auditoria: 'Parecer de auditoria',
  laudo: 'Laudo de avaliação',
  outro_documento: 'Outro documento',
};
export const VALIDITY_LABELS: Record<string, string> = {
  vencido: 'Vencido',
  a_vencer: 'A vencer',
  vigente: 'Vigente',
  sem_validade: 'Sem validade',
};

export const FIELD_LABELS: Record<string, string> = {
  portfolioManagerUserId: 'Gestor (usuário)',
  name: 'Nome',
  manager: 'Gestora',
  administrator: 'Administrador',
  custodian: 'Custodiante',
  anbimaTypeCode: 'Tipo ANBIMA',
  fees: 'Taxas',
  listed: 'Listagem',
  ticker: 'Ticker',
  condominium: 'Condomínio',
  auditor: 'Auditor',
  registrar: 'Escriturador',
  distributor: 'Distribuidor',
  terms: 'Prazos',
  kind: 'Tipo',
};

/** Os prestadores do fundo, na ordem em que a ficha os mostra. */
export const PROVIDERS = [
  { key: 'gestora', label: 'Gestora', group: 'manager' },
  { key: 'administrador', label: 'Administrador', group: 'administrator' },
  { key: 'custodiante', label: 'Custodiante', group: 'custodian' },
  { key: 'auditor', label: 'Auditor', group: 'auditor' },
  { key: 'escriturador', label: 'Escriturador', group: 'registrar' },
  { key: 'distribuidor', label: 'Distribuidor', group: 'distributor' },
] as const;
