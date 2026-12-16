/**
 * Comparação da carteira com a anterior que existe na mesma subclasse (pacote
 * taxas-provisoes-extrato, regras 1 a 5; portado de `carteira-comparacao.ts` do sistema anterior).
 *
 * É comparação pura de linhas: "entrou" não quer dizer compra e "saiu" não quer dizer venda.
 * Operação nasce de boleta ou de evento, nunca da diferença entre duas fotos (AGENTS.md, regra
 * de dado 1). A diferença é uma ferramenta de investigação dentro da quebra.
 *
 * O que mudou em relação ao sistema anterior (pacote, seção 7):
 * - a chave é o instrumento do cadastro; sem ele, a descrição. Identificador de preenchimento
 *   (`BR0000000000`) não identifica e nunca entra na chave;
 * - os lotes do mesmo papel somam antes de comparar (lá, o último apagava o primeiro);
 * - a tolerância é relativa, e a categoria "alterado" diz o que mudou (quantidade, preço, valor).
 *   Num fundo de crédito todo valor muda todo dia, e a quantidade é o que de fato se mexeu.
 */

export const COMPARISON_VERSION = '1.0.0';

export interface ComparableLine {
  /** O lugar da linha na carteira (identifica a linha sem nome). */
  order?: number;
  instrumentId: string | null;
  description: string;
  block: string;
  quantity: number | null;
  unitPrice: number | null;
  marketValue: number;
}

export type ComparisonCategory = 'entrou' | 'saiu' | 'alterado' | 'igual';
export type ComparisonChange = 'quantidade' | 'preco' | 'valor';

interface Side {
  lots: number;
  quantity: number | null;
  unitPrice: number | null;
  value: number;
}

export interface ComparisonRow {
  key: string;
  description: string;
  instrumentId: string | null;
  category: ComparisonCategory;
  /** O que difere, quando alterado. */
  changes: ComparisonChange[];
  current: Side | null;
  previous: Side | null;
  /** Valor de hoje − valor da anterior (o que falta conta zero). */
  valueDelta: number;
  /** Quantidade de hoje − quantidade da anterior; nulo quando nenhuma das duas traz quantidade. */
  quantityDelta: number | null;
  /** A variação de quantidade × o PU (o de hoje; na falta, o da anterior): só uma ordem de grandeza. */
  quantityDeltaValue: number | null;
  /** PU de hoje − PU da anterior; nulo quando um dos lados não tem PU (entrou, saiu, sem preço). */
  unitPriceDelta: number | null;
  /** A variação do PU sobre o PU da anterior, em %; nula sem PU anterior ou com PU anterior zero. */
  unitPriceDeltaPct: number | null;
  /** A variação do valor sobre o valor da anterior, em %; nula sem valor anterior (entrou) ou zero. */
  valueDeltaPct: number | null;
}

export interface PortfolioComparison {
  rows: ComparisonRow[];
  counts: Record<ComparisonCategory, number>;
  currentTotal: number;
  previousTotal: number;
  /** A variação das linhas; não é a variação do PL (passivo, a pagar e a receber ficam de fora). */
  totalDelta: number;
  methodVersion: string;
}

const ORDER: Record<ComparisonCategory, number> = { entrou: 0, saiu: 1, alterado: 2, igual: 3 };

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

/**
 * A chave da linha: o instrumento do cadastro; sem ele, o bloco e a descrição sem acento. A linha
 * sem instrumento e com descrição de preenchimento (`BR0000000000`) não tem nome que a distinga
 * das outras: ela vale por si (pelo lugar que ocupa na carteira) e nunca se junta a outra nem
 * se pareia com a do outro dia, porque juntar três fundos num papel só seria inventar.
 */
export function lineKey(
  line: Pick<ComparableLine, 'instrumentId' | 'description' | 'block'> & { order?: number },
) {
  if (line.instrumentId) return `i:${line.instrumentId}`;
  const label = normalize(line.description);
  if (!label || /^BR0+$/.test(label)) return `u:${normalize(line.block)}|${line.order ?? 0}`;
  return `d:${normalize(line.block)}|${label}`;
}
/** Os lotes do mesmo papel viram uma linha: soma quantidade e valor, e o PU sai da razão. */
function groupLines(
  lines: ComparableLine[],
): Map<string, Side & { description: string; id: string | null }> {
  const grouped = new Map<string, Side & { description: string; id: string | null }>();
  for (const line of lines) {
    const key = lineKey(line);
    const found = grouped.get(key);
    if (!found) {
      grouped.set(key, {
        lots: 1,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        value: line.marketValue,
        description: line.description,
        id: line.instrumentId,
      });
      continue;
    }
    found.lots += 1;
    found.value += line.marketValue;
    if (line.quantity !== null) found.quantity = (found.quantity ?? 0) + line.quantity;
    // Com mais de um lote, o PU é o médio (valor ÷ quantidade), e só existe se todos os lotes
    // trazem PU: um PU inventado apareceria como mudança de preço.
    found.unitPrice =
      found.unitPrice !== null &&
      line.unitPrice !== null &&
      found.quantity !== null &&
      found.quantity !== 0
        ? found.value / found.quantity
        : null;
  }
  return grouped;
}

/** A variação de quantidade e o que ela vale ao PU (sem quantidade dos dois lados, nada). */
function quantityVariation(
  a: Side | null,
  b: Side | null,
): Pick<ComparisonRow, 'quantityDelta' | 'quantityDeltaValue'> {
  if ((a?.quantity ?? null) === null && (b?.quantity ?? null) === null) {
    return { quantityDelta: null, quantityDeltaValue: null };
  }
  const delta = (a?.quantity ?? 0) - (b?.quantity ?? 0);
  const price = a?.unitPrice ?? b?.unitPrice ?? null;
  return { quantityDelta: delta, quantityDeltaValue: price === null ? null : delta * price };
}
/** delta ÷ base em %, sem base não há percentual. */
function pctOf(delta: number | null, base: number | null | undefined): number | null {
  if (delta === null || base === null || base === undefined || base === 0) return null;
  return (delta / Math.abs(base)) * 100;
}

/** A variação do PU, em valor e em %, só quando os dois lados trazem PU. */
function unitPriceVariation(
  a: Side | null,
  b: Side | null,
): Pick<ComparisonRow, 'unitPriceDelta' | 'unitPriceDeltaPct'> {
  if (a?.unitPrice == null || b?.unitPrice == null) {
    return { unitPriceDelta: null, unitPriceDeltaPct: null };
  }
  const delta = a.unitPrice - b.unitPrice;
  return { unitPriceDelta: delta, unitPriceDeltaPct: pctOf(delta, b.unitPrice) };
}

/** Difere além da tolerância relativa (a tolerância é uma fração: 0,000001 = 0,0001%). */
function differs(a: number | null, b: number | null, tolerance: number): boolean {
  if (a === null || b === null) return a !== b;
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return scale === 0 ? false : Math.abs(a - b) > tolerance * scale;
}

/**
 * Compara a carteira com a anterior. O idêntico continua na lista: esconder o que não mudou
 * esconderia o denominador de "quanto da carteira mexeu". Ordem: entrou, saiu, alterado, igual;
 * dentro de cada categoria, pela maior diferença financeira.
 */
export function comparePortfolios(
  current: ComparableLine[],
  previous: ComparableLine[],
  options: { tolerance?: number } = {},
): PortfolioComparison {
  const tolerance = options.tolerance ?? 1e-6;
  const now = groupLines(current);
  const before = groupLines(previous);
  const keys = new Set([...now.keys(), ...before.keys()]);

  const rows: ComparisonRow[] = [...keys].map((key) => {
    const a = now.get(key) ?? null;
    const b = before.get(key) ?? null;
    const changes: ComparisonChange[] = [];
    let category: ComparisonCategory;
    if (a && !b) category = 'entrou';
    else if (!a && b) category = 'saiu';
    else if (a && b) {
      if (differs(a.quantity, b.quantity, tolerance)) changes.push('quantidade');
      if (differs(a.unitPrice, b.unitPrice, tolerance)) changes.push('preco');
      if (differs(a.value, b.value, tolerance)) changes.push('valor');
      category = changes.length > 0 ? 'alterado' : 'igual';
    } else category = 'igual';
    const side = (s: (Side & { description: string; id: string | null }) | null): Side | null =>
      s ? { lots: s.lots, quantity: s.quantity, unitPrice: s.unitPrice, value: s.value } : null;
    return {
      key,
      // A descrição de preenchimento (`BR0000000000`) não diz o que é o papel: vale a do outro dia.
      description:
        [a?.description, b?.description].find((d) => d && !/^BR0+$/i.test(d)) ??
        (a ?? b)?.description ??
        '',
      instrumentId: (a ?? b)?.id ?? null,
      category,
      changes,
      current: side(a),
      previous: side(b),
      valueDelta: (a?.value ?? 0) - (b?.value ?? 0),
      valueDeltaPct: pctOf((a?.value ?? 0) - (b?.value ?? 0), b?.value),
      ...quantityVariation(a, b),
      ...unitPriceVariation(a, b),
    };
  });

  rows.sort(
    (x, y) =>
      ORDER[x.category] - ORDER[y.category] ||
      Number(y.changes.includes('quantidade')) - Number(x.changes.includes('quantidade')) ||
      Math.abs(y.valueDelta) - Math.abs(x.valueDelta) ||
      x.description.localeCompare(y.description),
  );

  const counts: Record<ComparisonCategory, number> = { entrou: 0, saiu: 0, alterado: 0, igual: 0 };
  for (const row of rows) counts[row.category] += 1;
  const currentTotal = current.reduce((sum, l) => sum + l.marketValue, 0);
  const previousTotal = previous.reduce((sum, l) => sum + l.marketValue, 0);
  return {
    rows,
    counts,
    currentTotal,
    previousTotal,
    totalDelta: currentTotal - previousTotal,
    methodVersion: COMPARISON_VERSION,
  };
}
