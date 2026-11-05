import type { Book } from '../types/ledger.types';

/**
 * Reconciliação do livro da gestora (IBOR) contra a carteira do administrador (ABOR) num dia
 * (ADR 0003). Função pura. O que não bate vira **quebra** com motivo, nunca operação deduzida:
 * a quantidade que o administrador tem e o livro não conhece é "operação fora do livro" — o
 * aviso de que falta uma boleta.
 */

export interface AdministratorPortfolio {
  positionDate: string;
  netAssets: number;
  quotaValue: number;
  quotaCount: number;
  lines: {
    instrumentId: string | null;
    block: string;
    quantity: number | null;
    description: string;
  }[];
}

export type BreakKind =
  | 'quantidade_divergente'
  | 'ativo_so_no_administrador'
  | 'ativo_so_no_livro'
  | 'linha_sem_instrumento'
  | 'cotas_divergentes';

export interface ReconciliationBreak {
  kind: BreakKind;
  instrumentId: string | null;
  description: string;
  book: number | null;
  administrator: number | null;
  difference: number | null;
}

export interface ReconciliationResult {
  date: string;
  breaks: ReconciliationBreak[];
  /** Nenhuma quebra de quantidade nem de cotas: o dia do livro pode ganhar o selo de oficial. */
  matches: boolean;
}

const QUANTITY_TOLERANCE = 1e-6;

export function reconcileBook(
  book: Book,
  administrator: AdministratorPortfolio,
): ReconciliationResult {
  const breaks: ReconciliationBreak[] = [];
  const adminQuantities = new Map<string, { quantity: number; description: string }>();

  for (const line of administrator.lines) {
    if (line.block === 'caixa') continue;
    if (!line.instrumentId) {
      breaks.push({
        kind: 'linha_sem_instrumento',
        instrumentId: null,
        description: line.description,
        book: null,
        administrator: line.quantity,
        difference: null,
      });
      continue;
    }
    // O administrador pode trazer o mesmo papel em lotes: soma por instrumento.
    const current = adminQuantities.get(line.instrumentId) ?? {
      quantity: 0,
      description: line.description,
    };
    current.quantity += line.quantity ?? 0;
    adminQuantities.set(line.instrumentId, current);
  }

  for (const [instrumentId, admin] of adminQuantities) {
    const held = book.holdings.get(instrumentId);
    if (!held) {
      breaks.push({
        kind: 'ativo_so_no_administrador',
        instrumentId,
        description: admin.description,
        book: 0,
        administrator: admin.quantity,
        difference: admin.quantity,
      });
    } else if (Math.abs(held.quantity - admin.quantity) > QUANTITY_TOLERANCE) {
      breaks.push({
        kind: 'quantidade_divergente',
        instrumentId,
        description: admin.description,
        book: held.quantity,
        administrator: admin.quantity,
        difference: admin.quantity - held.quantity,
      });
    }
  }
  for (const [instrumentId, held] of book.holdings) {
    if (!adminQuantities.has(instrumentId)) {
      breaks.push({
        kind: 'ativo_so_no_livro',
        instrumentId,
        description: instrumentId,
        book: held.quantity,
        administrator: 0,
        difference: -held.quantity,
      });
    }
  }
  if (Math.abs(book.quotas - administrator.quotaCount) > QUANTITY_TOLERANCE) {
    breaks.push({
      kind: 'cotas_divergentes',
      instrumentId: null,
      description: 'Cotas do fundo',
      book: book.quotas,
      administrator: administrator.quotaCount,
      difference: administrator.quotaCount - book.quotas,
    });
  }
  return { date: administrator.positionDate, breaks, matches: breaks.length === 0 };
}
