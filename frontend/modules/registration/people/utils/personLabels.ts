/** Rótulos em português dos códigos de Pessoas. Código desconhecido aparece como veio. */

export const ROLE_LABELS: Record<string, string> = {
  cotista: 'Cotista',
  devedor: 'Devedor',
  contraparte: 'Contraparte',
  prestador: 'Prestador',
  contato: 'Contato',
};

export const KYC_LABELS: Record<string, string> = {
  nao_iniciado: 'Não iniciado',
  em_analise: 'Em análise',
  aprovado: 'Aprovado',
  reprovado: 'Reprovado',
  vencido: 'Vencido',
};

export const RISK_LABELS: Record<string, string> = {
  baixo: 'Baixo',
  medio: 'Médio',
  alto: 'Alto',
};

export const INVESTOR_PROFILE_LABELS: Record<string, string> = {
  geral: 'Geral',
  qualificado: 'Qualificado',
  profissional: 'Profissional',
};

export const SUITABILITY_LABELS: Record<string, string> = {
  conservador: 'Conservador',
  moderado: 'Moderado',
  arrojado: 'Arrojado',
};

export const PENDENCY_LABELS: Record<string, string> = {
  sem_documento: 'Sem documento',
  sem_papel: 'Sem papel',
  kyc_pendente: 'KYC pendente',
  kyc_vencido: 'KYC vencido',
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  identidade: 'Documento de identidade',
  comprovante_endereco: 'Comprovante de endereço',
  contrato_social: 'Contrato social',
  procuracao: 'Procuração',
  ficha_cadastral: 'Ficha cadastral',
  kyc: 'KYC',
  outro: 'Outro',
};

export const KIND_LABELS: Record<string, string> = { pf: 'PF', pj: 'PJ' };

export const SOURCE_LABELS: Record<string, string> = {
  manual: 'Manual',
  sistema_anterior: 'Sistema anterior',
};

export const label = (map: Record<string, string>, code: string | null | undefined): string =>
  code ? (map[code] ?? code) : '';
