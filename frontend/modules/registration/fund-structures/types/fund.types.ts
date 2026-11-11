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
  tipo_de_classe_sugerido: 'Tipo de classe a confirmar',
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

export const FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  manager: 'Gestora',
  administrator: 'Administrador',
  custodian: 'Custodiante',
  anbimaTypeCode: 'Tipo ANBIMA',
  fees: 'Taxas',
  listed: 'Listado',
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
