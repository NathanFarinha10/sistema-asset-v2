/**
 * Os tipos de documento da gestora e do ativo (instrumento), com o rótulo e o grupo de cada um.
 * Ficam em `shared` porque o Cadastro (que guarda e lista o que vale) e a Governança (que guarda
 * o histórico e a evidência dos eventos) leem a mesma lista.
 *
 * O grupo diz como a regra do vigente trata o tipo (`shared/domain/fundDocuments.ts`):
 * - `comunicado`: fato com data (ata, relatório do agente fiduciário, IPTU de cada ano). Não vale
 *   nem é substituído; fica só no histórico.
 * - `gestao`: documento com versões; vale a mais nova de cada tipo (e de cada título, nos tipos que
 *   convivem: seguro, certidão, matrícula, garantia...).
 */

export const MANAGER_DOCUMENT_TYPES = [
  'contrato_social',
  'ato_declaratorio_cvm',
  'adesao_anbima',
  'formulario_referencia',
  'politica_risco',
  'politica_compliance',
  'codigo_etica',
  'seguro',
  'certidao',
  'outro',
] as const;
export type ManagerDocumentType = (typeof MANAGER_DOCUMENT_TYPES)[number];

export const MANAGER_DOCUMENT_TYPE_LABELS: Record<ManagerDocumentType, string> = {
  contrato_social: 'Contrato social',
  ato_declaratorio_cvm: 'Ato declaratório da CVM',
  adesao_anbima: 'Adesão à ANBIMA',
  formulario_referencia: 'Formulário de referência',
  politica_risco: 'Política de risco',
  politica_compliance: 'Política de compliance',
  codigo_etica: 'Código de ética',
  seguro: 'Seguro',
  certidao: 'Certidão',
  outro: 'Outro',
};

/** Os tipos de documento do instrumento (aba Documentos, pedido do usuário de 16/11/2026). */
export const INSTRUMENT_DOCUMENT_TYPES = [
  'termo_securitizacao',
  'escritura_emissao',
  'escritura_cci',
  'contrato_cessao',
  'contrato_garantia',
  'laudo_avaliacao',
  'relatorio_rating',
  'relatorio_agente_fiduciario',
  'ata_assembleia',
  'matricula_imovel',
  'certidao_onus',
  'iptu',
  'contrato_imovel',
  'outro',
] as const;
export type InstrumentDocumentType = (typeof INSTRUMENT_DOCUMENT_TYPES)[number];

export const INSTRUMENT_DOCUMENT_TYPE_LABELS: Record<InstrumentDocumentType, string> = {
  termo_securitizacao: 'Termo de securitização',
  escritura_emissao: 'Escritura de emissão',
  escritura_cci: 'Escritura de CCI',
  contrato_cessao: 'Contrato de cessão',
  contrato_garantia: 'Contrato de garantia',
  laudo_avaliacao: 'Laudo de avaliação',
  relatorio_rating: 'Relatório de rating',
  relatorio_agente_fiduciario: 'Relatório do agente fiduciário',
  ata_assembleia: 'Ata de assembleia',
  matricula_imovel: 'Matrícula do imóvel',
  certidao_onus: 'Certidão de ônus',
  iptu: 'IPTU',
  contrato_imovel: 'Contrato de compra e venda',
  outro: 'Outro',
};

/** Fatos com data do ativo: não são versões de nada. */
const INSTRUMENT_FACT_TYPES: ReadonlySet<string> = new Set([
  'ata_assembleia',
  'relatorio_agente_fiduciario',
  'iptu',
]);

/** O grupo do documento da gestora: todos têm versões. */
export const MANAGER_DOCUMENT_GROUP = 'gestao' as const;

/** O grupo do documento do ativo: ata, relatório do agente e IPTU são fatos com data. */
export const instrumentDocumentGroup = (type: string): 'comunicado' | 'gestao' =>
  INSTRUMENT_FACT_TYPES.has(type) ? 'comunicado' : 'gestao';
