/** Os nomes que a pessoa lê no lugar dos códigos da API (Cadastro › Gestoras). */

export const STATUS_LABELS: Record<string, string> = {
  ativa: 'Ativa',
  suspensa: 'Suspensa',
  encerrada: 'Encerrada',
};

export const CATEGORY_LABELS: Record<string, string> = {
  gestor_de_recursos: 'Gestor de recursos',
  administrador_fiduciario: 'Administrador fiduciário',
  gestor_e_administrador: 'Gestor de recursos e administrador fiduciário',
};

export const OFFICER_LABELS: Record<string, string> = {
  diretor_gestao: 'Diretor de gestão',
  diretor_compliance: 'Diretor de compliance',
  diretor_risco: 'Diretor de risco',
  diretor_pld: 'Diretor de PLD',
  contato_operacional: 'Contato operacional',
  contato_comercial: 'Contato comercial',
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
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

export const ISSUE_LABELS: Record<string, string> = {
  sem_codigo_cvm: 'Sem código CVM',
  sem_diretor_gestao: 'Sem diretor de gestão',
  sem_diretor_compliance: 'Sem diretor de compliance',
  sem_diretor_risco: 'Sem diretor de risco',
  documento_vencido: 'Documento vencido',
  documento_a_vencer: 'Documento a vencer',
};

export const VALIDITY_LABELS: Record<string, string> = {
  vencido: 'Vencido',
  a_vencer: 'A vencer',
  vigente: 'Vigente',
  sem_validade: 'Sem validade',
};

/** Cada campo da ficha com o nome que se lê (as fontes e a edição usam o mesmo nome). */
export const FIELD_LABELS: Record<string, string> = {
  razao_social: 'Razão social',
  codigo_cvm: 'Código CVM',
  codigo_anbima: 'Código ANBIMA',
  categoria_cvm: 'Categoria na CVM',
  ato_autorizacao: 'Ato de autorização',
  data_autorizacao: 'Data da autorização',
  inicio_atividades: 'Início das atividades',
  situacao: 'Situação',
  site: 'Site',
  email: 'E-mail',
  telefone: 'Telefone',
  endereco: 'Endereço',
  cidade: 'Cidade',
  uf: 'UF',
  cep: 'CEP',
  observacoes: 'Observações',
};

export const label = (labels: Record<string, string>, value: string | null) =>
  value === null ? '—' : (labels[value] ?? value);

/** CEP em 8 dígitos como `01310-100`. */
export const formatZip = (zip: string | null): string | null =>
  zip && zip.length === 8 ? `${zip.slice(0, 5)}-${zip.slice(5)}` : zip;
