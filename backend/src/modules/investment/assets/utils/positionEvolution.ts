import { latestPositionIdsAt } from './latestPositions';

/**
 * A evolução da posição de um ativo mês a mês (função pura, ADR 0008): valor, quantidade, PU médio
 * e quanto da variação veio da quantidade e quanto veio do preço. Cada data usa a carteira vigente
 * de cada classe até ela (a mesma regra da exposição por classe de ativo) e soma só a exposição
 * própria. Nada se deduz de diferença entre fotos: a variação é conta sobre as duas posições, e a
 * tela só lê.
 */
export const POSITION_EVOLUTION_METHOD_VERSION = '1.0.0';

export interface EvolutionPosition {
  id: string;
  fundId: string;
  classId: string;
  date: string;
}

export interface EvolutionLine {
  positionId: string;
  quantity: number | null;
  unitPrice: number | null;
  marketValue: number;
  exposure: string;
}

export interface PositionChange {
  /** Valor agora − valor no ponto anterior. */
  value: number;
  /** Variação sobre o valor anterior; nula quando o anterior é zero. */
  pct: number | null;
  /** (quantidade agora − quantidade antes) × PU antes. Nulo sem quantidade ou sem PU nos dois pontos. */
  quantityEffect: number | null;
  /** (PU agora − PU antes) × quantidade agora. Quantidade + preço somam a variação do valor. */
  priceEffect: number | null;
}

export interface EvolutionPoint {
  date: string;
  /** Soma do valor das posições próprias. */
  value: number;
  /** Soma das quantidades; nula se alguma posição própria não tem quantidade. */
  quantity: number | null;
  /** PU médio ponderado: valor ÷ quantidade. Nulo sem quantidade ou com quantidade zero. */
  unitPrice: number | null;
  funds: number;
  /** Contra o ponto anterior da série; nulo no primeiro. */
  change: PositionChange | null;
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

function pointAt(
  date: string,
  positions: EvolutionPosition[],
  linesByPosition: Map<string, EvolutionLine[]>,
): Omit<EvolutionPoint, 'change'> {
  const chosen = latestPositionIdsAt(positions, date);
  const held = chosen.flatMap((id) =>
    (linesByPosition.get(id) ?? [])
      .filter((line) => line.exposure === 'propria')
      .map((line) => ({ line, fundId: positions.find((p) => p.id === id)?.fundId ?? id })),
  );
  const value = sum(held.map(({ line }) => line.marketValue));
  const quantity = held.some(({ line }) => line.quantity === null)
    ? null
    : sum(held.map(({ line }) => line.quantity ?? 0));
  return {
    date,
    value,
    quantity,
    unitPrice: quantity !== null && quantity !== 0 ? value / quantity : null,
    funds: new Set(held.map(({ fundId }) => fundId)).size,
  };
}

function changeBetween(
  before: Omit<EvolutionPoint, 'change'>,
  now: Omit<EvolutionPoint, 'change'>,
): PositionChange {
  const delta = now.value - before.value;
  const canSplit =
    before.quantity !== null &&
    now.quantity !== null &&
    before.unitPrice !== null &&
    now.unitPrice !== null;
  return {
    value: delta,
    pct: before.value !== 0 ? delta / Math.abs(before.value) : null,
    quantityEffect: canSplit ? (now.quantity! - before.quantity!) * before.unitPrice! : null,
    priceEffect: canSplit ? (now.unitPrice! - before.unitPrice!) * now.quantity! : null,
  };
}

/**
 * A série nas `dates` (crescentes). `positions` vêm da mais nova para a mais antiga, como o
 * repositório entrega; `lines` são só as linhas do ativo. Datas em que nenhum fundo detém o ativo
 * entram com valor zero (a saída fica visível), desde que o ativo já tenha aparecido.
 */
export function positionEvolution(
  positions: EvolutionPosition[],
  lines: EvolutionLine[],
  dates: string[],
): EvolutionPoint[] {
  const linesByPosition = new Map<string, EvolutionLine[]>();
  for (const line of lines) {
    linesByPosition.set(line.positionId, [...(linesByPosition.get(line.positionId) ?? []), line]);
  }
  const points: Omit<EvolutionPoint, 'change'>[] = [];
  for (const date of dates) {
    const point = pointAt(date, positions, linesByPosition);
    // Antes da primeira posição não há série.
    if (points.length === 0 && point.funds === 0) continue;
    points.push(point);
  }
  return points.map((point, index) => ({
    ...point,
    change: index === 0 ? null : changeBetween(points[index - 1], point),
  }));
}
