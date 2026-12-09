/**
 * Áreas de trabalho da gestora. Cada área tem uma fila em Atividades › Filas por área
 * (docs/referencia/arquitetura-de-paginas.md). Substitui o mapa de áreas do Wealth
 * herdado do HighSDK.
 *
 * Desde 26/11/2026 são quatro áreas de equipe, e toda atividade cai numa delas. As antigas mesas
 * deixaram de ser fila e, desde 09/12/2026, o conceito de mesa saiu do sistema (ADR 0012, adendo).
 */
export interface WorkArea {
  slug: string;
  label: string;
}

export const WORK_AREAS: WorkArea[] = [
  { slug: 'analise', label: 'Análise' },
  { slug: 'monitoramento', label: 'Monitoramento' },
  { slug: 'gestao', label: 'Gestão' },
  { slug: 'backoffice', label: 'Backoffice' },
];

const AREA_SLUGS = new Set(WORK_AREAS.map((area) => area.slug));

export function isValidArea(slug: string): boolean {
  return AREA_SLUGS.has(slug);
}

export function areaLabel(slug: string): string {
  return WORK_AREAS.find((area) => area.slug === slug)?.label ?? slug;
}

/* ------------------------- as áreas que deixaram de existir ------------------------- */

/**
 * Para onde vai um item (ou uma pessoa, série ou solicitação) da área antiga, na divisão de
 * 26/11/2026:
 * - Backoffice e Gestão continuam;
 * - Risco e compliance vai para o Backoffice (decisão do usuário);
 * - Comercial vai para a Gestão;
 * - a mesa de crédito deu a etapa de análise da esteira (Análise) e o resto, como as pendências
 *   da servicer (Monitoramento);
 * - as demais mesas recebiam a ordem da esteira, que agora é da Gestão.
 * Área que já é uma das quatro volta como está; área desconhecida, nula.
 */
export function reclassifyLegacyArea(slug: string, origin: string | null): string | null {
  if (isValidArea(slug)) return slug;
  switch (slug) {
    case 'risco-compliance':
      return 'backoffice';
    case 'comercial':
      return 'gestao';
    case 'mesa-credito':
      return origin === 'esteira' ? 'analise' : 'monitoramento';
    case 'mesa-real-estate':
    case 'mesa-renda-fixa':
    case 'mesa-renda-variavel':
    case 'mesa-derivativos':
      return 'gestao';
    default:
      return null;
  }
}
