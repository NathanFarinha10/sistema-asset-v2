/**
 * O vocabulário da organização (ADR 0012). As unidades, os nomes, os cargos e as ligações
 * são dado (Gestão › Organização); aqui ficam só os tipos fixos, que o código interpreta.
 */

export const ORG_UNIT_KINDS = ['grupo', 'gestora', 'area'] as const;
export type OrgUnitKind = (typeof ORG_UNIT_KINDS)[number];

/**
 * Onde cada tipo de unidade pode ficar. A área é a folha da árvore. Unidades antigas do tipo
 * `mesa`, que seguem no banco sem uso, são ignoradas na leitura.
 */
export const ALLOWED_PARENTS: Record<OrgUnitKind, OrgUnitKind[]> = {
  grupo: [],
  gestora: ['grupo'],
  area: ['grupo', 'gestora'],
};

export const AREA_KINDS = [
  { id: 'investimentos', label: 'Investimentos' },
  { id: 'risco_compliance', label: 'Risco e compliance' },
  { id: 'operacoes', label: 'Operações' },
  { id: 'comercial_ri', label: 'Comercial e RI' },
  { id: 'corporativo', label: 'Corporativo' },
] as const;
export type AreaKind = (typeof AREA_KINDS)[number]['id'];
export const AREA_KIND_IDS = AREA_KINDS.map((a) => a.id) as [AreaKind, ...AreaKind[]];

/** Os cargos da carga inicial; depois, são editados na tela. */
export const INITIAL_JOB_TITLES: { name: string; areaKind: AreaKind | null }[] = [
  { name: 'CIO e diretor de gestão', areaKind: 'investimentos' },
  { name: 'Gestor de portfólio', areaKind: 'investimentos' },
  { name: 'Analista de investimentos', areaKind: 'investimentos' },
  { name: 'Analista de crédito', areaKind: 'investimentos' },
  { name: 'Analista de real estate', areaKind: 'investimentos' },
  { name: 'Trader', areaKind: 'investimentos' },
  { name: 'Diretor de risco e compliance', areaKind: 'risco_compliance' },
  { name: 'Analista de risco e compliance', areaKind: 'risco_compliance' },
  { name: 'Analista de operações', areaKind: 'operacoes' },
  { name: 'Controller', areaKind: 'operacoes' },
  { name: 'Comercial e RI', areaKind: 'comercial_ri' },
  { name: 'Jurídico', areaKind: 'corporativo' },
  { name: 'Dados e tecnologia', areaKind: 'corporativo' },
];
