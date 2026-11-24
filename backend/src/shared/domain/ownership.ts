/** Sem acento, caixa nem espaço sobrando: a forma em que os nomes de sócio se comparam. */
const foldName = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/**
 * O quadro societário de um instrumento (pacote real-estate-equity, seções 3.2 e 3.3; grafo de
 * participação da arquitetura-alvo). Quem detém quanto do instrumento, em cada vigência. Funções
 * puras: conferem o quadro antes de gravar e calculam a participação atravessando os níveis.
 *
 * O que o quadro é e o que não é:
 * - **É** a lista dos sócios diretos de um instrumento (a SPE do empreendimento, uma holding),
 *   com percentual opcional. Um sócio é outro instrumento do cadastro ou, quando é de fora (um
 *   parceiro que não é ativo da gestora), só um nome.
 * - **Não é** posição: quanto um fundo tem de um papel vem da carteira, e a cota que o fundo
 *   detém não passa por aqui. O quadro liga o papel aos donos dele.
 * - **Percentual ausente não vira zero.** A fatia da HDI em cada holding não existe nos dados do
 *   sistema anterior; o caminho sem percentual é contado à parte para a tela dizer que a
 *   resposta está incompleta.
 */

export const OWNERSHIP_VERSION = '1.0.0';

/** Um sócio direto. `instrumentId` ou `name`, nunca os dois. */
export interface Holder {
  instrumentId: string | null;
  /** O nome do sócio que não é instrumento do cadastro. */
  name: string | null;
  /** De 0 (exclusive) a 100; nulo quando não se sabe. */
  pct: number | null;
}

/** O quadro de cada instrumento, pelo id do instrumento detido. */
export type OwnershipMap = ReadonlyMap<string, readonly Holder[]>;

export type HoldersCheck =
  { ok: true; holders: Holder[]; sum: number } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): HoldersCheck => ({ ok: false, code, message });

/** A soma dos percentuais pode passar de 100 só por arredondamento da fonte. */
const TOLERANCE = 0.0001;

/** Percentual com até quatro casas, como a planilha traz (0,0798%). */
export const roundPct = (value: number): number => Math.round(value * 10_000) / 10_000;

/**
 * Os instrumentos que detêm, direta ou indiretamente, o `instrumentId` (seus donos, os donos
 * dos donos…). Ciclo não trava.
 */
export function ownersOf(ownership: OwnershipMap, instrumentId: string): Set<string> {
  const found = new Set<string>();
  const pending = [instrumentId];
  while (pending.length > 0) {
    const current = pending.pop() as string;
    for (const holder of ownership.get(current) ?? []) {
      if (holder.instrumentId && !found.has(holder.instrumentId)) {
        found.add(holder.instrumentId);
        pending.push(holder.instrumentId);
      }
    }
  }
  return found;
}

/**
 * Confere o quadro novo de `heldId` antes de gravar. O `ownership` é o quadro vigente dos demais
 * instrumentos (o de `heldId` é o que está sendo trocado).
 *
 * Recusa: sócio sem identidade (nem instrumento nem nome), os dois ao mesmo tempo, o instrumento
 * sócio de si mesmo, sócio repetido, percentual fora de (0, 100], soma acima de 100% e ciclo
 * (o sócio já é detido, direta ou indiretamente, por este instrumento).
 */
export function checkHolders(
  heldId: string,
  input: readonly Holder[],
  ownership: OwnershipMap,
): HoldersCheck {
  const holders: Holder[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    const name = raw.name?.trim() || null;
    if (raw.instrumentId && name) {
      return refuse(
        'SOCIO_AMBIGUO',
        'Cada sócio é um instrumento do cadastro ou só um nome, não os dois.',
      );
    }
    if (!raw.instrumentId && !name) {
      return refuse('SOCIO_SEM_IDENTIDADE', 'Todo sócio precisa de um instrumento ou de um nome.');
    }
    if (raw.instrumentId === heldId) {
      return refuse('SOCIO_DE_SI_MESMO', 'Um instrumento não pode ser sócio de si mesmo.');
    }
    if (name && name.length > 200) {
      return refuse('NOME_LONGO', 'O nome do sócio tem no máximo 200 caracteres.');
    }
    let pct: number | null = null;
    if (raw.pct !== null) {
      if (!Number.isFinite(raw.pct) || raw.pct <= 0 || raw.pct > 100) {
        return refuse('PERCENTUAL_INVALIDO', 'O percentual deve ficar entre 0 e 100.');
      }
      pct = roundPct(raw.pct);
    }
    const key = raw.instrumentId ? `i:${raw.instrumentId}` : `n:${foldName(name as string)}`;
    if (seen.has(key)) {
      return refuse('SOCIO_REPETIDO', 'O mesmo sócio aparece duas vezes: some os percentuais.');
    }
    seen.add(key);
    holders.push({ instrumentId: raw.instrumentId, name, pct });
  }

  const sum = roundPct(holders.reduce((total, holder) => total + (holder.pct ?? 0), 0));
  if (sum > 100 + TOLERANCE) {
    return refuse('SOMA_ACIMA_DE_100', `Os percentuais somam ${sum}%, mais que 100%.`);
  }

  for (const holder of holders) {
    if (holder.instrumentId && ownersOf(ownership, holder.instrumentId).has(heldId)) {
      return refuse(
        'CICLO_NA_PARTICIPACAO',
        'Este sócio já é detido por este instrumento: a cadeia não pode fechar em ciclo.',
      );
    }
  }
  return { ok: true, holders, sum };
}

export interface QuadroSummary {
  /** A soma dos percentuais informados. */
  sum: number;
  /** Sócios sem percentual. */
  withoutPct: number;
  /** O que falta para 100%; nulo se algum sócio não tem percentual (a conta não fecha). */
  remainder: number | null;
}

export function summarize(holders: readonly Holder[]): QuadroSummary {
  const sum = roundPct(holders.reduce((total, holder) => total + (holder.pct ?? 0), 0));
  const withoutPct = holders.filter((holder) => holder.pct === null).length;
  return {
    sum,
    withoutPct,
    remainder: holders.length > 0 && withoutPct === 0 ? roundPct(Math.max(0, 100 - sum)) : null,
  };
}

export interface EffectiveStake {
  /** A participação de `ownerId` em `targetId`, somados os caminhos que têm percentual. */
  pct: number;
  /** Quantos caminhos entraram na soma. */
  paths: number;
  /** Caminhos que chegam ao alvo mas passam por um sócio sem percentual: ficam de fora. */
  incompletePaths: number;
}

/**
 * Quanto `ownerId` detém de `targetId` atravessando os níveis: o produto dos percentuais ao
 * longo de cada caminho, somado entre os caminhos (quem tem 50% de duas holdings que têm 40% da
 * mesma SPE tem 40% dela). Caminho sem percentual não vira zero em silêncio: é contado em
 * `incompletePaths`, para a tela poder dizer que o resultado está incompleto.
 */
export function effectiveStake(
  ownership: OwnershipMap,
  ownerId: string,
  targetId: string,
): EffectiveStake {
  if (ownerId === targetId) return { pct: 100, paths: 1, incompletePaths: 0 };

  // O que cada instrumento detém, direto: dono -> [(detido, pct)].
  const holds = new Map<string, { heldId: string; pct: number | null }[]>();
  for (const [heldId, holders] of ownership) {
    for (const holder of holders) {
      if (!holder.instrumentId) continue;
      const list = holds.get(holder.instrumentId) ?? [];
      list.push({ heldId, pct: holder.pct });
      holds.set(holder.instrumentId, list);
    }
  }

  const reaches = (from: string, goal: string, trail: Set<string>): boolean => {
    if (from === goal) return true;
    if (trail.has(from)) return false;
    const next = new Set(trail).add(from);
    return (holds.get(from) ?? []).some((edge) => reaches(edge.heldId, goal, next));
  };

  let pct = 0;
  let paths = 0;
  let incompletePaths = 0;
  const walk = (current: string, factor: number, trail: Set<string>) => {
    if (trail.has(current)) return;
    const next = new Set(trail).add(current);
    for (const edge of holds.get(current) ?? []) {
      if (edge.pct === null) {
        if (reaches(edge.heldId, targetId, next)) incompletePaths += 1;
        continue;
      }
      const part = (factor * edge.pct) / 100;
      if (edge.heldId === targetId) {
        pct += part;
        paths += 1;
      } else {
        walk(edge.heldId, part, next);
      }
    }
  };
  walk(ownerId, 100, new Set());
  return { pct: roundPct(pct), paths, incompletePaths };
}

export interface HoldingNode {
  instrumentId: string;
  /** O percentual direto do pai neste nó. */
  pct: number | null;
  /** A participação da raiz neste nó, pelo caminho até aqui; nula se algum degrau não tem percentual. */
  effectivePct: number | null;
  children: HoldingNode[];
}

/**
 * O que um instrumento detém, em árvore: cada nível com o percentual direto e o efetivo da raiz.
 * Quem é detido por dois caminhos aparece nos dois (cada caminho é uma linha), e o ciclo não
 * trava a descida.
 */
export function holdingsTree(ownership: OwnershipMap, rootId: string): HoldingNode[] {
  const holds = new Map<string, { heldId: string; pct: number | null }[]>();
  for (const [heldId, holders] of ownership) {
    for (const holder of holders) {
      if (!holder.instrumentId) continue;
      const list = holds.get(holder.instrumentId) ?? [];
      list.push({ heldId, pct: holder.pct });
      holds.set(holder.instrumentId, list);
    }
  }
  const build = (
    current: string,
    factor: number | null,
    trail: ReadonlySet<string>,
  ): HoldingNode[] => {
    if (trail.has(current)) return [];
    const next = new Set(trail).add(current);
    return (holds.get(current) ?? []).map((edge) => {
      const effective = factor === null || edge.pct === null ? null : (factor * edge.pct) / 100;
      return {
        instrumentId: edge.heldId,
        pct: edge.pct,
        effectivePct: effective === null ? null : roundPct(effective),
        children: build(edge.heldId, effective, next),
      };
    });
  };
  return build(rootId, 100, new Set());
}
