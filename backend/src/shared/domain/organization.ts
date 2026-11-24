/**
 * O vocabulário da organização (ADR 0012). As unidades, os nomes, os cargos e as ligações
 * são dado (Gestão › Organização); aqui ficam só os tipos fixos, que o código interpreta.
 */

export const ORG_UNIT_KINDS = ['grupo', 'gestora', 'area', 'mesa'] as const;
export type OrgUnitKind = (typeof ORG_UNIT_KINDS)[number];

/** Onde cada tipo de unidade pode ficar. */
export const ALLOWED_PARENTS: Record<OrgUnitKind, OrgUnitKind[]> = {
  grupo: [],
  gestora: ['grupo'],
  area: ['grupo', 'gestora'],
  mesa: ['area'],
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

/**
 * As especialidades de mesa; o nome da mesa é livre. A mesa é dado (taxonomia e escopo) e não
 * abre página de trabalho: a Visão das Mesas saiu da navegação em 24/11/2026. Os ids das cinco primeiras
 * são os das mesas da navegação de antes do ADR 0012.
 */
export const DESK_SPECIALTIES = [
  { id: 'credito', label: 'Crédito privado e estruturado' },
  { id: 'real-estate', label: 'Real estate' },
  { id: 'renda-fixa', label: 'Renda fixa e caixa' },
  { id: 'renda-variavel', label: 'Ações e fundos listados' },
  { id: 'derivativos', label: 'Derivativos e hedge' },
  { id: 'private-equity', label: 'Private equity e participações' },
  { id: 'multiestrategia', label: 'Multiestratégia e alocação' },
] as const;
export type DeskSpecialty = (typeof DESK_SPECIALTIES)[number]['id'];
export const DESK_SPECIALTY_IDS = DESK_SPECIALTIES.map((s) => s.id) as [
  DeskSpecialty,
  ...DeskSpecialty[],
];

export const DESK_FUND_ROLES = ['responsavel', 'participante'] as const;
export type DeskFundRole = (typeof DESK_FUND_ROLES)[number];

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
