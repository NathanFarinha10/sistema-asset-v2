/** Os nomes que a pessoa lê no lugar dos códigos da API (Cadastro › Prestadores). */

export const STATUS_LABELS: Record<string, string> = {
  ativo: 'Ativo',
  suspenso: 'Suspenso',
  encerrado: 'Encerrado',
};

/** As funções fixas. A digitada (consultor, assessor jurídico…) aparece como foi escrita. */
export const ROLE_LABELS: Record<string, string> = {
  administrador: 'Administrador',
  custodiante: 'Custodiante',
  auditor: 'Auditor',
  escriturador: 'Escriturador',
  distribuidor: 'Distribuidor',
  agencia_rating: 'Agência de rating',
  outro: 'Outra função',
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  contrato: 'Contrato',
  aditivo: 'Aditivo',
  nivel_de_servico: 'Nível de serviço',
  due_diligence: 'Due diligence',
  certidao: 'Certidão',
  politica: 'Política',
  outro: 'Outro',
};

export const CONTRACT_STATE_LABELS: Record<string, string> = {
  a_iniciar: 'A iniciar',
  vigente: 'Vigente',
  a_vencer: 'A vencer',
  vencido: 'Vencido',
  rescindido: 'Rescindido',
};

export const VALIDITY_LABELS: Record<string, string> = {
  vencido: 'Vencido',
  a_vencer: 'A vencer',
  vigente: 'Vigente',
  sem_validade: 'Sem validade',
};

/** Cada campo da ficha com o nome que se lê (as fontes e a edição usam o mesmo nome). */
export const FIELD_LABELS: Record<string, string> = {
  nome: 'Nome de uso',
  razao_social: 'Razão social',
  codigo_cvm: 'Código CVM',
  codigo_anbima: 'Código ANBIMA',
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
