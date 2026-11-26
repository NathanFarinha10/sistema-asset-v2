/**
 * Áreas de trabalho da gestora. Cada área tem uma fila em Atividades › Filas por área
 * (docs/referencia/arquitetura-de-paginas.md). Substitui o mapa de áreas do Wealth
 * herdado do HighSDK.
 *
 * Desde 26/11/2026 são quatro áreas de equipe, e toda atividade cai numa delas. As mesas deixaram
 * de ser fila e viraram etiquetas da atividade (`deskSlugs`, o slug da mesa na organização, ADR
 * 0012): guiam um dashboard de visualização que virá depois.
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

/** O prefixo das áreas antigas de mesa (`mesa-credito`, `mesa-real-estate`, ...). */
const LEGACY_DESK_PREFIX = 'mesa-';

/**
 * A mesa que uma área antiga de mesa representava, como etiqueta: `mesa-credito` → `credito`.
 * Nulo para as outras áreas.
 */
export function legacyAreaDesk(slug: string): string | null {
  return slug.startsWith(LEGACY_DESK_PREFIX) ? slug.slice(LEGACY_DESK_PREFIX.length) : null;
}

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
