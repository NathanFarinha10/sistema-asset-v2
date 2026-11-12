import type { ReconciliationPolicy } from './policy';

/**
 * A investigação de uma quebra: a carteira do administrador de um dia contra a anterior que
 * existe (pacote reconciliacao, regras 6, 8, 10 e 11; `compararCarteiras` portada com duas
 * mudanças: casa pelo instrumento do cadastro e soma os lotes). Funções puras.
 *
 * Tudo aqui é leitura e sugestão. A diferença entre duas fotos nunca vira operação (regra de
 * dado 1): a tela diz "parece venda", e quem lança é uma pessoa, com documento.
 */

export interface PortfolioLine {
  instrumentId: string | null;
  block: string;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  marketValue: number;
  /** Vencimento do papel (AAAA-MM-DD), quando o arquivo traz. */
  maturity?: string | null;
  /** CNPJ do emissor no arquivo: separa as linhas sem instrumento que vêm com o mesmo nome. */
  issuerCnpj?: string | null;
}

export interface PortfolioProvision {
  code: string | null;
  /** `C` (a receber) ou `D` (a pagar). */
  direction: string | null;
  value: number;
}

export interface Portfolio {
  date: string;
  source: string;
  lines: PortfolioLine[];
  provisions: PortfolioProvision[];
  receivables: number | null;
  payables: number | null;
  quotaCount: number;
  quotaValue: number;
  netAssets: number;
}

export type LineChange = 'entrou' | 'saiu' | 'alterado' | 'igual';

export interface ComparedLine {
  key: string;
  instrumentId: string | null;
  label: string;
  block: string;
  change: LineChange;
  lots: number;
  previousQuantity: number | null;
  currentQuantity: number | null;
  previousPrice: number | null;
  currentPrice: number | null;
  previousValue: number;
  currentValue: number;
  valueChange: number;
  /** (quantidade de hoje − quantidade de antes) × preço de hoje (o de antes, se o ativo saiu). */
  quantityEffect: number;
  /** O resto da variação: marcação. */
  priceEffect: number;
  maturity: string | null;
  issuerCnpj: string | null;
}

interface Summed {
  instrumentId: string | null;
  label: string;
  block: string;
  quantity: number;
  hasQuantity: boolean;
  value: number;
  lots: number;
  maturity: string | null;
  issuerCnpj: string | null;
}

const EPSILON = 1e-6;
const round = (value: number) => Math.round(value * 100) / 100;

/**
 * A chave da linha: o instrumento do cadastro. Sem ele, o bloco, o emissor e a descrição: o
 * ISIN de preenchimento não identifica (regra de dado 2), e duas cotas sem código de emissores
 * diferentes não são a mesma linha.
 */
const keyOf = (line: PortfolioLine) =>
  line.instrumentId ??
  `sem:${line.block}:${line.issuerCnpj ?? ''}:${line.description.trim().toLowerCase()}`;

function sumLots(lines: PortfolioLine[]): Map<string, Summed> {
  const map = new Map<string, Summed>();
  for (const line of lines) {
    const key = keyOf(line);
    const current = map.get(key) ?? {
      instrumentId: line.instrumentId,
      label: line.description,
      block: line.block,
      quantity: 0,
      hasQuantity: false,
      value: 0,
      lots: 0,
      maturity: line.maturity ?? null,
      issuerCnpj: line.issuerCnpj ?? null,
    };
    if (line.quantity !== null) {
      current.quantity += line.quantity;
      current.hasQuantity = true;
    }
    current.value += line.marketValue;
    current.lots += 1;
    map.set(key, current);
  }
  return map;
}

const priceOf = (line: Summed | undefined) =>
  line && line.hasQuantity && Math.abs(line.quantity) > EPSILON ? line.value / line.quantity : null;

/**
 * Linha a linha. O que está só de um lado aparece ("entrou", "saiu") e vem primeiro; depois, o
 * resto pelo tamanho da diferença. O idêntico fica na lista: sumi-lo esconderia o denominador.
 */
export function compareDays(previous: Portfolio, current: Portfolio): ComparedLine[] {
  const before = sumLots(previous.lines);
  const after = sumLots(current.lines);
  const rows: ComparedLine[] = [];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const b = before.get(key);
    const a = after.get(key);
    const previousQuantity = b?.hasQuantity ? b.quantity : null;
    const currentQuantity = a?.hasQuantity ? a.quantity : null;
    const previousPrice = priceOf(b);
    const currentPrice = priceOf(a);
    const previousValue = b?.value ?? 0;
    const currentValue = a?.value ?? 0;
    const valueChange = currentValue - previousValue;
    const referencePrice = currentPrice ?? previousPrice;
    const quantityGap = (currentQuantity ?? 0) - (previousQuantity ?? 0);
    // Sem quantidade (caixa, imóvel), a linha que entra ou sai é toda movimento.
    const quantityEffect =
      referencePrice !== null ? quantityGap * referencePrice : a && b ? 0 : valueChange;
    const change: LineChange = !b
      ? 'entrou'
      : !a
        ? 'saiu'
        : Math.abs(quantityGap) > EPSILON ||
            Math.abs(valueChange) > EPSILON ||
            Math.abs((currentPrice ?? 0) - (previousPrice ?? 0)) > EPSILON
          ? 'alterado'
          : 'igual';
    rows.push({
      key,
      instrumentId: (a ?? b)?.instrumentId ?? null,
      label: (a ?? b)?.label ?? key,
      block: (a ?? b)?.block ?? '',
      change,
      lots: Math.max(a?.lots ?? 0, b?.lots ?? 0),
      previousQuantity,
      currentQuantity,
      previousPrice,
      currentPrice,
      previousValue: round(previousValue),
      currentValue: round(currentValue),
      valueChange: round(valueChange),
      quantityEffect: round(quantityEffect),
      priceEffect: round(valueChange - quantityEffect),
      maturity: (a ?? b)?.maturity ?? null,
      issuerCnpj: (a ?? b)?.issuerCnpj ?? null,
    });
  }
  const rank = (row: ComparedLine) => (row.change === 'entrou' || row.change === 'saiu' ? 0 : 1);
  return rows.sort(
    (x, y) => rank(x) - rank(y) || Math.abs(y.valueChange) - Math.abs(x.valueChange),
  );
}

export interface ProvisionBalance {
  code: string;
  direction: string;
  previous: number;
  current: number;
  change: number;
}

/**
 * O saldo das provisões por código e sentido. A provisão sem vencimento é saldo corrente numa
 * linha só (21 venda a liquidar, 28 rendimento a receber, 999): o que se confere é o saldo, não
 * a baixa de uma linha (armadilhas 4 e 5).
 */
export function provisionBalances(previous: Portfolio, current: Portfolio): ProvisionBalance[] {
  const sum = (portfolio: Portfolio) => {
    const map = new Map<string, number>();
    for (const p of portfolio.provisions) {
      const key = `${p.code ?? 'sem código'}|${p.direction ?? '?'}`;
      map.set(key, (map.get(key) ?? 0) + p.value);
    }
    return map;
  };
  const before = sum(previous);
  const after = sum(current);
  return [...new Set([...before.keys(), ...after.keys()])]
    .map((key) => {
      const [code, direction] = key.split('|');
      const b = before.get(key) ?? 0;
      const a = after.get(key) ?? 0;
      return { code, direction, previous: round(b), current: round(a), change: round(a - b) };
    })
    .sort((x, y) => Math.abs(y.change) - Math.abs(x.change));
}

export interface Bridge {
  netAssetsChange: number;
  linesChange: number;
  quantityEffect: number;
  priceEffect: number;
  receivablesChange: number | null;
  payablesChange: number | null;
  /** Variação das linhas + Δ a receber − Δ a pagar − ΔPL: fecha em centavos. */
  residual: number | null;
  /** Cotas emitidas ou resgatadas × cota do dia. */
  quotaFlow: number;
  /**
   * A variação do PL que não é preço nem cotista: despesa apropriada, diferença entre preço de
   * execução e de fechamento, ou dinheiro que não está em linha nenhuma do arquivo.
   */
  unexplained: number;
  unexplainedRelative: number;
}

/** A ponte do PL entre as duas carteiras (pacote, seção 6.2). */
export function bridge(previous: Portfolio, current: Portfolio, rows: ComparedLine[]): Bridge {
  const sum = (pick: (row: ComparedLine) => number) => rows.reduce((t, r) => t + pick(r), 0);
  const linesChange = sum((r) => r.valueChange);
  const quantityEffect = sum((r) => r.quantityEffect);
  const priceEffect = sum((r) => r.priceEffect);
  const netAssetsChange = current.netAssets - previous.netAssets;
  const open = current.receivables !== null && previous.receivables !== null;
  const receivablesChange = open ? current.receivables! - previous.receivables! : null;
  const payablesChange =
    current.payables !== null && previous.payables !== null
      ? current.payables - previous.payables
      : null;
  const residual =
    receivablesChange !== null && payablesChange !== null
      ? linesChange + receivablesChange - payablesChange - netAssetsChange
      : null;
  const quotaFlow = (current.quotaCount - previous.quotaCount) * current.quotaValue;
  const unexplained = netAssetsChange - priceEffect - quotaFlow;
  return {
    netAssetsChange: round(netAssetsChange),
    linesChange: round(linesChange),
    quantityEffect: round(quantityEffect),
    priceEffect: round(priceEffect),
    receivablesChange: receivablesChange === null ? null : round(receivablesChange),
    payablesChange: payablesChange === null ? null : round(payablesChange),
    residual: residual === null ? null : round(residual),
    quotaFlow: round(quotaFlow),
    unexplained: round(unexplained),
    unexplainedRelative: previous.netAssets ? unexplained / previous.netAssets : 0,
  };
}

export type SuggestionKind =
  | 'troca_de_fonte'
  | 'troca_de_codigo'
  | 'giro_de_caixa'
  | 'parece_compra'
  | 'parece_venda'
  | 'vencimento'
  | 'marcacao_fora_do_padrao'
  | 'valor_fora_do_arquivo'
  | 'lacuna';

export interface Suggestion {
  kind: SuggestionKind;
  /** A linha a que se refere; nulo quando é da carteira inteira. */
  key: string | null;
  text: string;
}

const brl = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const qty = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 6 });

/**
 * O que a diferença **parece**. Nunca grava nada: só orienta quem investiga.
 * - troca de fonte entre os dois dias: quem entra ou sai não é negócio (regra 11);
 * - fundo de caixa e compromissada: aplicação e resgate, não negócio a investigar (armadilha 10);
 * - papel que some no vencimento: vencimento, não venda;
 * - preço que salta com a quantidade parada: troca de critério ou erro do administrador;
 * - PL que varia sem ser preço nem cotista, acima da folga: dinheiro fora do arquivo.
 */
export function suggest(
  previous: Portfolio,
  current: Portfolio,
  rows: ComparedLine[],
  totals: Bridge,
  policy: ReconciliationPolicy,
  /** Dias úteis entre as duas carteiras (1 = vizinhas). */
  businessDaysApart: number,
): Suggestion[] {
  const suggestions: Suggestion[] = [];
  if (businessDaysApart > 1) {
    suggestions.push({
      kind: 'lacuna',
      key: null,
      text: `Há ${businessDaysApart - 1} dia(s) útil(eis) sem carteira entre as duas datas: o que aparece aqui pode ser a soma de mais de um dia.`,
    });
  }
  const sourceChanged = previous.source !== current.source;
  const cashLike = (label: string, block: string) =>
    block === 'caixa' || policy.cashLikeNames.some((name) => label.toLowerCase().includes(name));

  // A mesma cota com outro código: sai uma linha sem instrumento e entra outra do mesmo emissor,
  // com preço parecido. É assunto de cadastro, não negócio (pacote, regra 12 e armadilha 3).
  const swapped = new Set<string>();
  if (!sourceChanged) {
    const entered = rows.filter((r) => r.change === 'entrou' && r.issuerCnpj);
    for (const out of rows.filter((r) => r.change === 'saiu' && r.issuerCnpj)) {
      const twin = entered.find(
        (r) =>
          r.issuerCnpj === out.issuerCnpj &&
          !swapped.has(r.key) &&
          (r.instrumentId === null) !== (out.instrumentId === null) &&
          out.previousPrice !== null &&
          r.currentPrice !== null &&
          Math.abs(r.currentPrice / out.previousPrice - 1) <= policy.codeSwapPriceRelative,
      );
      if (!twin) continue;
      swapped.add(out.key).add(twin.key);
      const gap = (twin.currentQuantity ?? 0) - (out.previousQuantity ?? 0);
      const moved =
        Math.abs(gap) > Math.abs(out.previousQuantity ?? 0) * policy.quantityRelative + 1e-8;
      suggestions.push({
        kind: 'troca_de_codigo',
        key: twin.key,
        text:
          `${out.label} saiu e ${twin.label} entrou, do mesmo emissor e com preço parecido: parece o mesmo papel com outro código no arquivo. ` +
          'Ligue a linha sem instrumento ao cadastro em Cadastro › Fontes e correspondências. ' +
          (moved
            ? `A quantidade foi de ${qty(out.previousQuantity ?? 0)} para ${qty(twin.currentQuantity ?? 0)}: a diferença de ${qty(Math.abs(gap))} parece ${gap > 0 ? 'compra' : 'venda'}. `
            : '') +
          'Enquanto as duas linhas não forem a mesma, a variação de preço deste papel aparece como quantidade na ponte.',
      });
    }
  }

  for (const row of rows) {
    if (row.change === 'igual' || swapped.has(row.key)) continue;
    const gap = (row.currentQuantity ?? 0) - (row.previousQuantity ?? 0);
    const moved =
      Math.abs(gap) > Math.abs(row.previousQuantity ?? 0) * policy.quantityRelative + 1e-8;
    if (sourceChanged && (row.change === 'entrou' || row.change === 'saiu')) {
      suggestions.push({
        kind: 'troca_de_fonte',
        key: row.key,
        text: `${row.label}: a carteira trocou de fonte entre os dois dias. Quem aparece ou some de um lado só não é negócio.`,
      });
      continue;
    }
    if (moved && cashLike(row.label, row.block)) {
      suggestions.push({
        kind: 'giro_de_caixa',
        key: row.key,
        text: `${row.label}: ${gap > 0 ? 'aplicação' : 'resgate'} de caixa de ${brl(Math.abs(row.quantityEffect))}.`,
      });
      continue;
    }
    if (moved && row.change === 'saiu' && row.maturity && row.maturity <= current.date) {
      suggestions.push({
        kind: 'vencimento',
        key: row.key,
        text: `${row.label}: saiu da carteira no vencimento (${row.maturity.split('-').reverse().join('/')}). Parece vencimento, não venda.`,
      });
      continue;
    }
    if (moved) {
      suggestions.push({
        kind: gap > 0 ? 'parece_compra' : 'parece_venda',
        key: row.key,
        text: `${row.label}: parece ${gap > 0 ? 'compra ou subscrição' : 'venda ou resgate'} de ${qty(Math.abs(gap))} (${brl(Math.abs(row.quantityEffect))} ao preço da carteira). Confirme pela nota: o preço de execução não está no arquivo.`,
      });
      continue;
    }
    if (
      row.previousPrice !== null &&
      row.currentPrice !== null &&
      row.previousPrice !== 0 &&
      Math.abs(row.currentPrice / row.previousPrice - 1) > policy.priceJumpRelative
    ) {
      suggestions.push({
        kind: 'marcacao_fora_do_padrao',
        key: row.key,
        text: `${row.label}: o preço foi de ${qty(row.previousPrice)} para ${qty(row.currentPrice)} com a quantidade parada (${brl(row.priceEffect)}). Confira se é troca de critério de marcação ou erro do administrador.`,
      });
    }
  }

  if (swapped.size === 0 && Math.abs(totals.unexplainedRelative) > policy.unexplainedRelative) {
    suggestions.push({
      kind: 'valor_fora_do_arquivo',
      key: null,
      text: `O PL variou ${brl(totals.unexplained)} sem ser preço nem cotista (${(totals.unexplainedRelative * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% do PL). Pode ser liquidação em trânsito (dinheiro que saiu do a receber e não entrou em linha nenhuma), despesa ou erro do administrador.`,
    });
  }
  return suggestions;
}
