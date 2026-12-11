import { formatNumber } from '@/shared/utils/format';

import type {
  Entry,
  Granularity,
  LineValue,
  PeriodRow,
  StatementKind,
  TemplateLine,
} from '../schemas/statements.schemas';

export const PERIOD_STATUS_LABELS: Record<PeriodRow['status'], string> = {
  sem_apuracao: 'Sem apuração',
  rascunho: 'Rascunho',
  fechado: 'Fechado',
};

export const ACTION_LABELS: Record<string, string> = {
  iniciada: 'Apuração iniciada',
  editada: 'Valores editados',
  recalculada: 'Sugestões recalculadas',
  fechada: 'Mês fechado',
  reaberta: 'Apuração reaberta',
};

export const STATEMENT_LABELS: Record<StatementKind, string> = {
  dre: 'DRE',
  dfc: 'Fluxo de caixa',
  bp: 'Balanço',
};

export const LINE_KIND_LABELS = {
  line: 'Linha',
  subtotal: 'Subtotal',
  total: 'Total',
  header: 'Título',
} as const;

export const GRANULARITY_OPTIONS: { id: Granularity; label: string }[] = [
  { id: 'mensal', label: 'Mensal' },
  { id: 'trimestral', label: 'Trimestral' },
  { id: 'semestral', label: 'Semestral' },
  { id: 'anual', label: 'Anual' },
];

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** A competência (`AAAA-MM`) por extenso curto: "maio de 2026". */
export function monthLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  const name = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && name ? `${name} de ${match[1]}` : period;
}

/** Os anos que têm competência na lista, do mais novo para o mais antigo. */
export function yearsOf(periods: readonly Pick<PeriodRow, 'competencia'>[]): number[] {
  const years = new Set(periods.map((p) => Number(p.competencia.slice(0, 4))));
  return [...years].filter((y) => Number.isInteger(y)).sort((a, b) => b - a);
}

/** O valor como se digita: duas casas, vírgula decimal, sem milhar. */
export function toInputText(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/**
 * O número digitado ("1.234,56", "-50", "50,5"), ou `null` quando não é número. O ponto é
 * milhar e a vírgula é o decimal, como no resto da tela.
 */
export function parseAmount(text: string): number | null {
  const clean = text.trim().replace(/\s/g, '');
  if (clean === '' || !/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(clean)) return null;
  const value = Number(clean.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

export const formatAmount = (value: number): string => formatNumber(value, 2);

export type LineDrafts = Record<string, { value?: string; note?: string }>;

/**
 * As linhas que o analista mexeu, prontas para a API; a primeira inválida volta como erro. Linha
 * calculada ou sem mudança não vai. A tela não refaz conta: o motor devolve os totais.
 */
export function collectChanges(
  entry: Pick<Entry, 'demonstracoes'>,
  drafts: LineDrafts
): { ok: true; lines: LineValue[] } | { ok: false; message: string } {
  const lines: LineValue[] = [];
  for (const statement of entry.demonstracoes) {
    for (const line of statement.linhas) {
      const draft = line.id ? drafts[line.id] : undefined;
      if (!line.id || !draft || line.tipo !== 'line') continue;
      let value = line.valor_digitado;
      if (draft.value !== undefined) {
        const parsed = parseAmount(draft.value);
        if (parsed === null) {
          return { ok: false, message: `O valor de "${line.rotulo}" não é um número válido.` };
        }
        value = parsed;
      }
      const note = (draft.note ?? line.nota ?? '').trim();
      const changedValue = value !== line.valor_digitado;
      const changedNote = note !== (line.nota ?? '');
      if (changedValue || changedNote) {
        lines.push({ id: line.id, valor: value, nota: note === '' ? null : note });
      }
    }
  }
  return { ok: true, lines };
}

/** Uma linha de modelo em branco, para o editor. */
export function blankTemplateLine(statement: StatementKind, section = ''): TemplateLine {
  return {
    demonstracao: statement,
    secao: section,
    codigo: null,
    rotulo: '',
    tipo: 'line',
    sinal: 1,
    fonte_automatica: null,
  };
}

/** Move a linha de lugar sem mexer nas outras; fora dos limites, a lista volta igual. */
export function moveLine<T>(items: readonly T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) {
    return [...items];
  }
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item === undefined) return [...items];
  next.splice(to, 0, item);
  return next;
}
