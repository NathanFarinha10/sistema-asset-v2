/**
 * Demonstrações do fundo: DRE, fluxo de caixa e balanço apurados por competência (pacote
 * pagina-fundo, regras 16 e 19). Motor puro (ADR 0008): sem banco nem `req/res`.
 *
 * - `line` contribui com `valor × sinal` para o subtotal da sua seção;
 * - `subtotal` é a soma das linhas da mesma seção;
 * - `total` é a soma dos subtotais da demonstração;
 * - `header` é só rótulo.
 *
 * Na consolidação (trimestre, semestre, ano), DRE e fluxo somam os meses e o balanço vale o do
 * último mês. Só a apuração **fechada** entra.
 */

export const STATEMENTS_METHOD_VERSION = '1.0.0';

export const STATEMENT_KINDS = ['dre', 'dfc', 'bp'] as const;
export type StatementKind = (typeof STATEMENT_KINDS)[number];

export const STATEMENT_LABELS: Record<StatementKind, string> = {
  dre: 'DRE — Resultado',
  dfc: 'DFC — Fluxo de caixa',
  bp: 'BP — Balanço patrimonial',
};

export const LINE_KINDS = ['line', 'subtotal', 'total', 'header'] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const ENTRY_STATUSES = ['rascunho', 'fechado'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

/**
 * O que o rascunho sabe sugerir sozinho a partir do que o sistema já guarda (carteira publicada
 * e captação registrada). O resto é sempre digitado e fica com o selo de manual.
 */
export const AUTO_SOURCES = [
  'pl_final',
  'pl_inicial',
  'captacao_liquida',
  'resultado_economico',
  'ativos',
  'a_receber',
  'a_pagar',
  'disponibilidades',
  'cf_saldo_inicial',
  'cf_saldo_final',
] as const;
export type AutoSource = (typeof AUTO_SOURCES)[number];

export const AUTO_SOURCE_LABELS: Record<AutoSource, string> = {
  pl_final: 'PL do último dia com carteira do mês',
  pl_inicial: 'PL do último dia com carteira do mês anterior',
  captacao_liquida: 'Captação líquida registrada no mês (aportes − resgates)',
  resultado_economico: 'Variação do PL menos a captação líquida',
  ativos: 'Carteira de ativos, sem o caixa',
  a_receber: 'Valores a receber da carteira',
  a_pagar: 'Valores a pagar da carteira',
  disponibilidades: 'Caixa da carteira',
  cf_saldo_inicial: 'Caixa da carteira do mês anterior',
  cf_saldo_final: 'Caixa da carteira do fim do mês',
};

export type AutoValues = Partial<Record<AutoSource, number>>;

/** A linha de um modelo (e a "forma" de uma linha de apuração). */
export interface LineDef {
  statement: StatementKind;
  section: string;
  code: string | null;
  label: string;
  kind: LineKind;
  /** `1` ou `-1`. */
  sign: number;
  autoSource: AutoSource | null;
}

/** Uma linha de apuração: a forma mais o valor digitado e a sugestão automática. */
export interface EntryLine extends LineDef {
  position: number;
  autoValue: number | null;
  value: number;
  edited: boolean;
  note: string | null;
}

export interface ComputedLine {
  position: number;
  section: string;
  code: string | null;
  label: string;
  kind: LineKind;
  /** Com o sinal aplicado nas linhas e nos totais. */
  value: number;
  /** O valor digitado, sem o sinal. */
  rawValue: number;
  sign: number;
  edited: boolean;
  autoValue: number | null;
  autoSource: AutoSource | null;
  note: string | null;
}

export interface ComputedStatement {
  statement: StatementKind;
  lines: ComputedLine[];
  /** O total da demonstração (na DRE, o resultado). */
  total: number;
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** Resolve subtotais e totais de uma apuração (regra 16). */
export function computeStatements(lines: readonly EntryLine[]): ComputedStatement[] {
  const out: ComputedStatement[] = [];
  for (const statement of STATEMENT_KINDS) {
    const own = lines
      .filter((l) => l.statement === statement)
      .sort((a, b) => a.position - b.position);
    if (own.length === 0) continue;

    const sectionSum = (section: string) =>
      own
        .filter((l) => l.kind === 'line' && l.section === section)
        .reduce((sum, l) => sum + l.value * l.sign, 0);

    const subtotals = new Map<string, number>();
    for (const l of own) if (l.kind === 'subtotal') subtotals.set(l.section, sectionSum(l.section));
    const totalValue = [...subtotals.values()].reduce((sum, v) => sum + v, 0);

    const computed: ComputedLine[] = own.map((l) => {
      let value = 0;
      if (l.kind === 'line') value = l.value * l.sign;
      else if (l.kind === 'subtotal') value = subtotals.get(l.section) ?? 0;
      else if (l.kind === 'total') value = totalValue;
      return {
        position: l.position,
        section: l.section,
        code: l.code,
        label: l.label,
        kind: l.kind,
        value: round2(value),
        rawValue: l.value,
        sign: l.sign,
        edited: l.edited,
        autoValue: l.autoValue,
        autoSource: l.autoSource,
        note: l.note,
      };
    });

    const totalLine = computed.find((l) => l.kind === 'total');
    out.push({
      statement,
      lines: computed,
      total: totalLine ? totalLine.value : round2(totalValue),
    });
  }
  return out;
}

export interface BalanceCheck {
  assets: number;
  liabilities: number;
  equity: number;
  /** Ativo − (passivo + PL); zero quando o balanço fecha. */
  difference: number;
  closes: boolean;
}

/**
 * Confere o balanço: ativo = passivo + patrimônio líquido. As seções se reconhecem pelo nome
 * ("Ativo", "Passivo", "Patrimônio líquido"). Sem balanço, não há conferência.
 */
export function balanceCheck(statement: ComputedStatement | undefined): BalanceCheck | null {
  if (!statement || statement.statement !== 'bp') return null;
  const sectionTotal = (pattern: RegExp) =>
    statement.lines
      .filter((l) => l.kind === 'subtotal' && pattern.test(l.section))
      .reduce((sum, l) => sum + l.value, 0);
  const assets = sectionTotal(/ativo/i);
  const liabilities = sectionTotal(/passivo/i);
  const equity = statement.lines
    .filter((l) => l.kind === 'line' && /patrim/i.test(l.section))
    .reduce((sum, l) => sum + l.value, 0);
  const difference = round2(assets - (liabilities + equity));
  return { assets, liabilities, equity, difference, closes: Math.abs(difference) < 0.01 };
}

/* ----------------------------------- consolidação ----------------------------------- */

export const GRANULARITIES = ['mensal', 'trimestral', 'semestral', 'anual'] as const;
export type Granularity = (typeof GRANULARITIES)[number];

export const GRANULARITY_LABELS: Record<Granularity, string> = {
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

const MONTH_ABBREVIATIONS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** A chave do período em que uma competência (`AAAA-MM`) cai. */
export function periodKey(competence: string, granularity: Granularity): string {
  const year = competence.slice(0, 4);
  const month = Number(competence.slice(5, 7));
  if (granularity === 'anual') return year;
  if (granularity === 'semestral') return `${year}-S${Math.ceil(month / 6)}`;
  if (granularity === 'trimestral') return `${year}-T${Math.ceil(month / 3)}`;
  return competence;
}

export function periodLabel(key: string, granularity: Granularity): string {
  if (granularity !== 'mensal') return key;
  return `${MONTH_ABBREVIATIONS[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`;
}

const lineKey = (l: LineDef) => `${l.statement}|${l.section}|${l.kind}|${l.label}`;

/**
 * Soma linha a linha as apurações de uma demonstração de fluxo (DRE, DFC). Os modelos podem ter
 * mudado de um mês para o outro, então as linhas se casam por demonstração, seção, tipo e rótulo,
 * não pela posição; a linha ausente num mês conta zero.
 */
export function sumFlowLines(entries: readonly (readonly EntryLine[])[]): EntryLine[] {
  const order: string[] = [];
  const merged = new Map<string, EntryLine>();
  for (const lines of entries) {
    for (const line of lines) {
      const key = lineKey(line);
      const seen = merged.get(key);
      if (!seen) {
        order.push(key);
        merged.set(key, { ...line, position: order.length - 1 });
        continue;
      }
      seen.value += line.value;
      seen.autoValue =
        seen.autoValue === null && line.autoValue === null
          ? null
          : (seen.autoValue ?? 0) + (line.autoValue ?? 0);
      seen.edited = seen.edited || line.edited;
      seen.note = null;
    }
  }
  return order.map((key) => merged.get(key)!);
}

/**
 * As linhas de uma demonstração consolidada a partir das apurações fechadas do período, da mais
 * antiga para a mais nova. DRE e fluxo somam; o balanço é posição e vale o do último mês.
 */
export function consolidateLines(
  entries: readonly (readonly EntryLine[])[],
  statement: StatementKind,
): EntryLine[] {
  if (entries.length === 0) return [];
  const own = entries.map((lines) => lines.filter((l) => l.statement === statement));
  if (statement === 'bp') return [...own[own.length - 1]];
  return sumFlowLines(own);
}

/* ------------------------------ do modelo à apuração ------------------------------ */

/**
 * As linhas de uma apuração nova: a forma do modelo, com a sugestão automática onde há fonte. A
 * linha de valor começa na sugestão (ou zero); subtotal e total não guardam valor.
 */
export function materializeLines(template: readonly LineDef[], auto: AutoValues): EntryLine[] {
  return template.map((l, position) => {
    const suggestion = l.autoSource ? (auto[l.autoSource] ?? null) : null;
    return {
      ...l,
      position,
      autoValue: suggestion,
      value: l.kind === 'line' ? (suggestion ?? 0) : 0,
      edited: false,
      note: null,
    };
  });
}

/**
 * Reaplica a sugestão: a linha que o analista não mexeu acompanha a sugestão nova; a que ele
 * editou mantém o valor, e só a sugestão ao lado é atualizada.
 */
export function refreshAuto(lines: readonly EntryLine[], auto: AutoValues): EntryLine[] {
  return lines.map((l) => {
    if (!l.autoSource) return l;
    const suggestion = auto[l.autoSource] ?? null;
    return { ...l, autoValue: suggestion, value: l.edited ? l.value : (suggestion ?? 0) };
  });
}

/* ------------------------------------ modelos-base ------------------------------------ */

const line = (
  statement: StatementKind,
  section: string,
  label: string,
  sign: number,
  autoSource: AutoSource | null = null,
  kind: LineKind = 'line',
): LineDef => ({ statement, section, code: null, label, kind, sign, autoSource });

const dre = (
  section: string,
  label: string,
  sign: number,
  autoSource?: AutoSource,
  kind?: LineKind,
) => line('dre', section, label, sign, autoSource ?? null, kind);
const dfc = (
  section: string,
  label: string,
  sign: number,
  autoSource?: AutoSource,
  kind?: LineKind,
) => line('dfc', section, label, sign, autoSource ?? null, kind);
const bp = (
  section: string,
  label: string,
  sign: number,
  autoSource?: AutoSource,
  kind?: LineKind,
) => line('bp', section, label, sign, autoSource ?? null, kind);

/** Fluxo de caixa e balanço são iguais entre os modelos-base; só a DRE muda por estratégia. */
const cashFlowBase: LineDef[] = [
  dfc('Atividades operacionais', 'Resultado líquido do período', 1, 'resultado_economico'),
  dfc('Atividades operacionais', '(+) Ajustes sem efeito caixa (PDD, marcação)', 1),
  dfc('Atividades operacionais', 'Variação de valores a receber', -1),
  dfc('Atividades operacionais', 'Variação de valores a pagar', 1),
  dfc('Atividades operacionais', 'Caixa das operações', 1, undefined, 'subtotal'),
  dfc('Atividades de captação', 'Captação líquida (aportes − resgates)', 1, 'captacao_liquida'),
  dfc('Atividades de captação', 'Caixa de captação', 1, undefined, 'subtotal'),
  dfc('Variação de caixa', 'Caixa no início do período', 1, 'cf_saldo_inicial'),
  dfc('Variação de caixa', 'Variação líquida de caixa', 1, undefined, 'total'),
  dfc('Variação de caixa', 'Caixa no fim do período', 1, 'cf_saldo_final'),
];

const balanceBase: LineDef[] = [
  bp('Ativo', 'Disponibilidades', 1, 'disponibilidades'),
  bp('Ativo', 'Carteira de ativos (a mercado)', 1, 'ativos'),
  bp('Ativo', 'Valores a receber', 1, 'a_receber'),
  bp('Ativo', 'Total do ativo', 1, undefined, 'subtotal'),
  bp('Passivo', 'Valores a pagar', 1, 'a_pagar'),
  bp('Passivo', 'Taxas e tributos a pagar', 1),
  bp('Passivo', 'Total do passivo', 1, undefined, 'subtotal'),
  bp('Patrimônio líquido', 'Patrimônio líquido', 1, 'pl_final'),
];

const commonExpenses: LineDef[] = [
  dre('Despesas', 'Taxa de administração', -1),
  dre('Despesas', 'Taxa de gestão', -1),
  dre('Despesas', 'Taxa de performance', -1),
  dre('Despesas', 'Tributos', -1),
  dre('Despesas', 'Outras despesas', -1),
  dre('Despesas', 'Total de despesas', -1, undefined, 'subtotal'),
];

export interface StarterTemplate {
  /** A chave estável do modelo-base (não muda com o nome). */
  key: string;
  name: string;
  description: string;
  lines: LineDef[];
}

/** Os três modelos-base do sistema anterior (pacote pagina-fundo): crédito, multimercado e FII. */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    key: 'credito_privado',
    name: 'Crédito privado',
    description: 'Fundos de crédito (CRI, CCI, debêntures): juros, correção, PDD e marcação.',
    lines: [
      dre('Receitas', 'Juros de ativos de crédito', 1),
      dre('Receitas', 'Correção monetária (IPCA, IGP-M)', 1),
      dre('Receitas', 'Rendimento de caixa e compromissadas', 1),
      dre('Receitas', 'Ganho de capital realizado', 1),
      dre('Receitas', 'Resultado de marcação (não realizado)', 1),
      dre('Receitas', 'Total de receitas', 1, undefined, 'subtotal'),
      dre('Despesas', 'Constituição de PDD', -1),
      ...commonExpenses,
      dre('Resultado', 'Resultado líquido do período', 1, undefined, 'total'),
      ...cashFlowBase,
      ...balanceBase,
    ],
  },
  {
    key: 'multimercado',
    name: 'Multimercado',
    description: 'Fundos multimercado: renda variável, renda fixa, derivativos e câmbio.',
    lines: [
      dre('Receitas', 'Resultado de renda variável', 1),
      dre('Receitas', 'Resultado de renda fixa', 1),
      dre('Receitas', 'Resultado de derivativos', 1),
      dre('Receitas', 'Resultado cambial', 1),
      dre('Receitas', 'Rendimento de caixa e compromissadas', 1),
      dre('Receitas', 'Resultado de marcação (não realizado)', 1),
      dre('Receitas', 'Total de receitas', 1, undefined, 'subtotal'),
      ...commonExpenses,
      dre('Resultado', 'Resultado líquido do período', 1, undefined, 'total'),
      ...cashFlowBase,
      ...balanceBase,
    ],
  },
  {
    key: 'fii',
    name: 'Fundo imobiliário (FII)',
    description: 'FIIs: aluguéis, CRI, ganho em imóveis e despesas imobiliárias.',
    lines: [
      dre('Receitas', 'Receita de aluguéis', 1),
      dre('Receitas', 'Receita de CRI e renda fixa', 1),
      dre('Receitas', 'Ganho de capital com imóveis', 1),
      dre('Receitas', 'Resultado de marcação (não realizado)', 1),
      dre('Receitas', 'Total de receitas', 1, undefined, 'subtotal'),
      dre('Despesas', 'Despesas dos imóveis (IPTU, condomínio, manutenção)', -1),
      ...commonExpenses,
      dre('Resultado', 'Resultado líquido do período', 1, undefined, 'total'),
      ...cashFlowBase,
      ...balanceBase,
    ],
  },
];

/* ------------------------------------- validação ------------------------------------- */

/**
 * O que está errado numa lista de linhas de modelo, em português. Vazio quando serve: cada
 * subtotal precisa de ao menos uma linha na seção, e a demonstração tem no máximo um total.
 */
export function templateProblems(lines: readonly LineDef[]): string[] {
  const problems: string[] = [];
  for (const statement of STATEMENT_KINDS) {
    const own = lines.filter((l) => l.statement === statement);
    if (own.filter((l) => l.kind === 'total').length > 1) {
      problems.push(`${STATEMENT_LABELS[statement]}: só pode haver um total.`);
    }
    for (const l of own.filter((x) => x.kind === 'subtotal')) {
      const hasLines = own.some((x) => x.kind === 'line' && x.section === l.section);
      if (!hasLines) {
        problems.push(
          `${STATEMENT_LABELS[statement]}: o subtotal "${l.label}" não tem linhas na seção "${l.section}".`,
        );
      }
    }
  }
  return problems;
}
