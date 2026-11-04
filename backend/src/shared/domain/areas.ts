/**
 * Áreas de trabalho da gestora. Cada área tem uma fila em Atividades › Filas por área
 * (docs/referencia/arquitetura-de-paginas.md). Substitui o mapa de áreas do Wealth
 * herdado do HighSDK.
 */
export interface WorkArea {
  slug: string;
  label: string;
}

export const WORK_AREAS: WorkArea[] = [
  { slug: 'backoffice', label: 'Backoffice' },
  { slug: 'mesa-credito', label: 'Mesa de crédito privado' },
  { slug: 'mesa-real-estate', label: 'Mesa de real estate' },
  { slug: 'mesa-renda-fixa', label: 'Mesa de renda fixa e caixa' },
  { slug: 'mesa-renda-variavel', label: 'Mesa de renda variável e fundos' },
  { slug: 'mesa-derivativos', label: 'Mesa de derivativos' },
  { slug: 'risco-compliance', label: 'Risco e compliance' },
  { slug: 'comercial', label: 'Comercial' },
  { slug: 'gestao', label: 'Gestão' },
];

const AREA_SLUGS = new Set(WORK_AREAS.map((area) => area.slug));

export function isValidArea(slug: string): boolean {
  return AREA_SLUGS.has(slug);
}

export function areaLabel(slug: string): string {
  return WORK_AREAS.find((area) => area.slug === slug)?.label ?? slug;
}
