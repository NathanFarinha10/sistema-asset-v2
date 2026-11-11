/**
 * Vocabulário do cadastro de instrumentos na tela. Os valores são os da API
 * (`/registration/instruments`); os rótulos são o que a pessoa lê.
 */

import { CATEGORY_LABELS, type InstrumentCategory } from '@/shared/config/instruments';

// Promovidos para `shared/config/instruments.ts` (usados também por Emissores e Ativos).
export {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  MOLD_LABELS,
  type IdentifierKind,
  type InstrumentCategory,
  type InstrumentMold,
} from '@/shared/config/instruments';
export const INSTRUMENT_CATEGORIES = Object.keys(CATEGORY_LABELS) as InstrumentCategory[];

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
  manual: 'Manual',
  sistema_anterior: 'Sistema anterior',
  gerado_na_carga: 'Gerado na carga',
  derivado_da_categoria: 'Derivado da categoria',
};

export const ISSUE_LABELS = {
  sem_identificador: 'Sem identificador',
  uniao_pendente: 'União a decidir',
  cota_sem_cnpj: 'Cota sem CNPJ',
} as const;
export type QualityIssue = keyof typeof ISSUE_LABELS;
export const QUALITY_ISSUES = Object.keys(ISSUE_LABELS) as QualityIssue[];

/** O filtro de pendência da tela: `todos` mostra tudo; o padrão é "com pendência". */
export type IssueFilter = 'todos' | 'com_pendencia' | QualityIssue;

export const UNION_REASON_LABELS: Record<string, string> = {
  mesmo_rotulo: 'Mesmo nome na mesma fonte',
  mesma_classe_pelo_nome: 'Mesma classe pelo nome',
  classe_a_confirmar: 'Classe a confirmar pela cota do dia',
};

/** O nome de um campo do cadastro na gaveta de proveniência. */
export const FIELD_LABELS: Record<string, string> = {
  name: 'Nome',
  category: 'Categoria',
  mold: 'Molde',
  desk: 'Mesa',
  issuerCnpj: 'CNPJ do emissor',
  notes: 'Observações',
};

/** Os tipos de identificador que uma pessoa pode digitar, e a dica de cada um. */
export const MANUAL_IDENTIFIER_KINDS = [
  { id: 'isin', hint: 'BRIMWLCRICW3' },
  { id: 'cetip', hint: '22G0893940' },
  { id: 'ticker', hint: 'HGAG11' },
  { id: 'matricula', hint: 'Matrícula do imóvel' },
  { id: 'selic_vencimento', hint: '210100|2026-09-01' },
  { id: 'rotulo_fonte', hint: 'O nome que a fonte dá ao papel' },
] as const;
