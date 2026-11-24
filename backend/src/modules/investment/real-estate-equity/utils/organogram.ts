import {
  holdingsTree,
  type Holder,
  type HoldingNode,
  type OwnershipMap,
} from '@shared/domain/ownership';

/**
 * O organograma da mesa de Real Estate (decisão do usuário de 24/11/2026): a cadeia de participação
 * DESENHADA A PARTIR DO CADASTRO, não uma prancha livre. Quem detém quem vem do quadro societário
 * dos instrumentos (com vigência); corrigir o desenho é corrigir o quadro. Função pura.
 *
 * Cada degrau traz o percentual direto e o efetivo da raiz (produto ao longo do caminho; nulo onde
 * algum degrau não tem percentual: ausente nunca vale zero) e os OUTROS sócios do mesmo
 * instrumento (parceiros de fora e co-sócios), para o desenho dizer o que falta para 100%.
 */

export const ORGANOGRAM_METHOD_VERSION = '1.0.0';

export interface OrganogramPartner {
  /** O instrumento do cadastro, ou nulo se o sócio é de fora (só um nome). */
  instrumentId: string | null;
  name: string;
  pct: number | null;
}

export interface OrganogramNode {
  instrumentId: string;
  name: string;
  /** O percentual direto do pai neste nó. */
  pct: number | null;
  /** A participação da raiz neste nó pelo caminho até aqui; nula se algum degrau não tem percentual. */
  effectivePct: number | null;
  /** O empreendimento com dados no Equity: a tela liga o nó à página dele. */
  projectId: string | null;
  /** Os outros sócios deste instrumento, além do pai. */
  partners: OrganogramPartner[];
  /** O que falta para 100% no quadro deste instrumento; nulo se algum sócio está sem percentual. */
  remainderPct: number | null;
  children: OrganogramNode[];
}

export interface Organogram {
  roots: OrganogramNode[];
  /** Quantos degraus da cadeia estão sem percentual (a tela diz que o efetivo está incompleto). */
  stepsWithoutPct: number;
}

export function buildOrganogram(
  ownership: OwnershipMap,
  names: ReadonlyMap<string, string>,
  projectIds: ReadonlySet<string>,
): Organogram {
  const nameOf = (id: string) => names.get(id) ?? 'Instrumento sem nome vigente';

  // As raízes: quem detém alguém e não é detido por ninguém no cadastro.
  const held = new Set(ownership.keys());
  const holders = new Set<string>();
  for (const list of ownership.values()) {
    for (const holder of list) if (holder.instrumentId) holders.add(holder.instrumentId);
  }
  const rootIds = [...holders]
    .filter((id) => !held.has(id))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  let withoutPct = 0;
  const build = (node: HoldingNode, parentId: string): OrganogramNode => {
    const quadro: readonly Holder[] = ownership.get(node.instrumentId) ?? [];
    if (node.pct === null) withoutPct += 1;
    const partners = quadro
      .filter((h) => h.instrumentId !== parentId)
      .map((h) => ({
        instrumentId: h.instrumentId,
        name: h.instrumentId ? nameOf(h.instrumentId) : (h.name ?? ''),
        pct: h.pct,
      }));
    const known = quadro.length > 0 && quadro.every((h) => h.pct !== null);
    const sum = quadro.reduce((acc, h) => acc + (h.pct ?? 0), 0);
    return {
      instrumentId: node.instrumentId,
      name: nameOf(node.instrumentId),
      pct: node.pct,
      effectivePct: node.effectivePct,
      projectId: projectIds.has(node.instrumentId) ? node.instrumentId : null,
      partners,
      remainderPct: known ? Math.round(Math.max(0, 100 - sum) * 10_000) / 10_000 : null,
      children: node.children
        .map((child) => build(child, node.instrumentId))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })),
    };
  };

  const roots = rootIds.map((rootId) => ({
    instrumentId: rootId,
    name: nameOf(rootId),
    pct: null,
    effectivePct: 100,
    projectId: projectIds.has(rootId) ? rootId : null,
    partners: [],
    remainderPct: null,
    children: holdingsTree(ownership, rootId)
      .map((node) => build(node, rootId))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })),
  }));
  return { roots, stepsWithoutPct: withoutPct };
}
