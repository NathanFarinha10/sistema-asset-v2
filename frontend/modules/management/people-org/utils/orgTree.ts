import type { DeskFund, OrgMember, OrgUnit, Organization } from '../schemas/org.schemas';

/**
 * A organização arrumada para a tela: o grupo, as gestoras, as áreas (as do grupo e as de
 * cada gestora) e as mesas de cada área, com as pessoas e os fundos de cada unidade. Função
 * pura: só arruma o que a API mandou, sem calcular nada.
 */
export interface UnitNode {
  unit: OrgUnit;
  people: OrgMember[];
  funds: DeskFund[];
  children: UnitNode[];
}

const byName = (a: UnitNode, b: UnitNode) => a.unit.nome.localeCompare(b.unit.nome, 'pt-BR');

export function buildTree(org: Pick<Organization, 'unidades' | 'pessoas' | 'fundos'>): {
  group: UnitNode | null;
  orphans: UnitNode[];
} {
  const nodes = new Map<string, UnitNode>(
    org.unidades.map((unit) => [
      unit.id,
      {
        unit,
        people: org.pessoas.filter((p) => p.unidade_id === unit.id),
        funds: org.fundos.filter((f) => f.mesa_id === unit.id),
        children: [],
      },
    ])
  );
  const roots: UnitNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.unit.mae_id ? nodes.get(node.unit.mae_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  for (const node of nodes.values()) node.children.sort(byName);
  const group = roots.find((n) => n.unit.tipo === 'grupo') ?? null;
  return { group, orphans: roots.filter((n) => n !== group).sort(byName) };
}

/** Onde uma unidade de cada tipo pode ficar (o mesmo que a API confere). */
export const PARENT_KINDS: Record<OrgUnit['tipo'], OrgUnit['tipo'][]> = {
  grupo: [],
  gestora: ['grupo'],
  area: ['grupo', 'gestora'],
  mesa: ['area'],
};

export const KIND_LABELS: Record<OrgUnit['tipo'], string> = {
  grupo: 'Grupo',
  gestora: 'Gestora',
  area: 'Área',
  mesa: 'Mesa',
};

/** Todas as pessoas de uma unidade e das que estão dentro dela, sem repetir. */
export function peopleUnder(node: UnitNode): number {
  const ids = new Set<string>();
  const walk = (n: UnitNode) => {
    for (const p of n.people) ids.add(p.usuario_id);
    n.children.forEach(walk);
  };
  walk(node);
  return ids.size;
}
