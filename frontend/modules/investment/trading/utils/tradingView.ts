import type { Capability } from '@/modules/management/auth';

/**
 * O que a tela da esteira precisa decidir sem refazer conta: qual formulário a etapa atual
 * abre, quem pode registrá-la e como mostrar cada etapa. Os números vêm prontos da API.
 */

export type StageId =
  'solicitacao' | 'analise' | 'pretrade' | 'aprovacao' | 'ordem' | 'conferencia';

export const STAGE_CAPABILITY: Record<Exclude<StageId, 'solicitacao'>, Capability> = {
  analise: 'esteira_analisar',
  pretrade: 'esteira_pretrade',
  aprovacao: 'esteira_aprovar',
  ordem: 'esteira_ordem',
  conferencia: 'esteira_conferir',
};

export const STATUS_FILTERS = [
  { id: 'em_andamento', label: 'Em andamento' },
  { id: 'concluida', label: 'Concluídas' },
  { id: 'reprovada', label: 'Reprovadas' },
  { id: 'cancelada', label: 'Canceladas' },
  { id: 'todas', label: 'Todas' },
] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number]['id'];

export const SEGMENT_OPTIONS = [
  { id: 'credito_privado', label: 'Crédito privado' },
  { id: 'titulos_publicos', label: 'Títulos públicos' },
  { id: 'fundos', label: 'Fundos' },
  { id: 'renda_variavel', label: 'Renda variável' },
  { id: 'imoveis', label: 'Imóveis' },
  { id: 'caixa', label: 'Caixa' },
] as const;
export type SegmentId = (typeof SEGMENT_OPTIONS)[number]['id'];

/** O segmento de cada categoria do cadastro (a mesma tabela da API). */
const CATEGORY_SEGMENTS: Record<string, SegmentId> = {
  cri: 'credito_privado',
  cra: 'credito_privado',
  debenture: 'credito_privado',
  ccb: 'credito_privado',
  cci: 'credito_privado',
  nota_comercial: 'credito_privado',
  titulo_bancario: 'credito_privado',
  credito_outro: 'credito_privado',
  titulo_publico: 'titulos_publicos',
  cota_fidc: 'fundos',
  cota_fii: 'fundos',
  cota_fundo: 'fundos',
  acao: 'renda_variavel',
  participacao: 'renda_variavel',
  opcao: 'renda_variavel',
  derivativo: 'renda_variavel',
  imovel: 'imoveis',
  caixa: 'caixa',
};

/**
 * A sugestão do formulário a partir do ativo escolhido. A cota de FIDC sugere crédito
 * privado (é crédito na prática), mas quem solicita confirma: a marca decide a análise.
 */
export function suggestFromCategory(category: string): {
  segment: SegmentId | null;
  privateCredit: boolean;
} {
  const segment = CATEGORY_SEGMENTS[category] ?? null;
  return { segment, privateCredit: segment === 'credito_privado' || category === 'cota_fidc' };
}

export type StageLook = 'feita' | 'atual' | 'pendente' | 'negativa' | 'nao_exigida';

export function stageLook(
  stage: { etapa: string; exigida: boolean; feita: boolean; resultado: string | null },
  current: string | null,
  status: string
): StageLook {
  if (!stage.exigida) return 'nao_exigida';
  if (stage.feita) return 'feita';
  if (stage.resultado === 'negativo') return 'negativa';
  if (status === 'em_andamento' && stage.etapa === current) return 'atual';
  return 'pendente';
}

/** "1.234,56" ou "1234.56" viram número; vazio vira nulo. */
export function parseAmount(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;
  // Com vírgula, ou com pontos de milhar (2.000.000), é o formato brasileiro.
  const brazilian = text.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(text);
  const normalized = brazilian ? text.replace(/\./g, '').replace(',', '.') : text;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Quanto a carteira-base tem de idade: acima de 5 dias corridos, a tela avisa. */
export const STALE_BASE_DAYS = 5;
export const isStaleBase = (days: number | null): boolean =>
  days !== null && days > STALE_BASE_DAYS;
