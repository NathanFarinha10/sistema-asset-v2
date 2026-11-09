import type { Classification, TaxonomyNode } from '../schemas/classification.schemas';

/** As abas da página, na URL como `?aba=`. */
export const SECTIONS = [
  { id: 'classes', label: 'Classes de ativo' },
  { id: 'eixos', label: 'Outros eixos' },
  { id: 'categorias', label: 'Padrão por categoria' },
  { id: 'ativos', label: 'Ativos' },
  { id: 'fundos', label: 'Mandato dos fundos' },
  { id: 'mesas', label: 'Exceções de mesa' },
] as const;
export type SectionId = (typeof SECTIONS)[number]['id'];
export const isSection = (id: string | null): id is SectionId => SECTIONS.some((s) => s.id === id);

export interface AssetClassTree {
  node: TaxonomyNode;
  children: TaxonomyNode[];
}

/** As classes de ativo com as subclasses, na ordem cadastrada. */
export function assetClassTree(nodes: TaxonomyNode[]): AssetClassTree[] {
  const ofAxis = nodes.filter((n) => n.eixo === 'classe_de_ativo');
  const byOrder = (a: TaxonomyNode, b: TaxonomyNode) =>
    a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR');
  return ofAxis
    .filter((n) => !n.mae_id)
    .sort(byOrder)
    .map((node) => ({
      node,
      children: ofAxis.filter((c) => c.mae_id === node.id).sort(byOrder),
    }));
}

/** O nome completo de um nó da classe de ativo: "Crédito privado › Crédito estruturado". */
export function nodeLabel(nodes: TaxonomyNode[], id: string | null): string {
  if (!id) return '—';
  const node = nodes.find((n) => n.id === id);
  if (!node) return '—';
  const parent = node.mae_id ? nodes.find((n) => n.id === node.mae_id) : null;
  return parent ? `${parent.nome} › ${node.nome}` : node.nome;
}

/** As opções de subclasse (e classe de topo sem subclasses) para escolher num seletor. */
export function assetClassOptions(nodes: TaxonomyNode[]): { id: string; label: string }[] {
  return assetClassTree(nodes).flatMap(({ node, children }) =>
    children.length > 0
      ? children.map((c) => ({ id: c.id, label: `${node.nome} › ${c.nome}` }))
      : [{ id: node.id, label: node.nome }]
  );
}

/** A mesa padrão de um nó (da regra aberta), ou nulo. */
export function deskOfNode(data: Classification, nodeId: string): string | null {
  return data.regras_de_mesa.find((r) => r.no_id === nodeId)?.mesa_id ?? null;
}

export const ORIGIN_LABELS: Record<string, string> = {
  excecao_do_ativo: 'Exceção do ativo',
  padrao_da_categoria: 'Padrão da categoria',
};
