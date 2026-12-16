/**
 * Fechamento do dia (portado de `fechamento-types` do sistema anterior, com os 13 testes; pacotes
 * livro-e-cota-gerencial e dashboard-geral): a carteira de cada subclasse chegou, conciliou e
 * fechou numa data?
 *
 * O universo é o das subclasses já vistas: é isso que permite dizer "faltou". Um fundo que nunca
 * teve carteira não aparece.
 *
 * Divergência (pacote livro-e-cota-gerencial, "Não trazer"): no sistema anterior, "validada" era
 * a conferência do analista. Aqui, a subclasse fecha quando a carteira do administrador conciliou
 * (o livro e a cota gerencial saíram do sistema em 14/12/2026).
 */

export const CLOSING_VERSION = '1.0.0';

export const CLOSING_STATUSES = ['ausente', 'divergente', 'a_validar', 'validada'] as const;
export type ClosingStatus = (typeof CLOSING_STATUSES)[number];

export const CLOSING_STATUS_LABELS: Record<ClosingStatus, string> = {
  ausente: 'Não recebida',
  divergente: 'Não conciliou',
  a_validar: 'A validar',
  validada: 'Fechada',
};

export interface KnownClass {
  fundId: string;
  fundName: string;
  classId: string;
  className: string | null;
}

export interface DayPosition {
  classId: string;
  positionId: string;
  netAssets: number | null;
  reconciled: boolean;
  /** Hoje sempre verdadeiro (a conferência da cota gerencial saiu junto com o livro). */
  validated: boolean;
}

export interface ClosingLine extends KnownClass {
  status: ClosingStatus;
  positionId: string | null;
  netAssets: number | null;
  /** A última data com carteira, quando a pedida está ausente. */
  lastDate: string | null;
  /** Dias corridos entre a última carteira e a data. */
  daysWithout: number | null;
}

export interface Closing {
  date: string;
  /** A data com carteira mais recente do sistema: o "hoje" real. */
  lastSystemDate: string | null;
  lines: ClosingLine[];
  total: number;
  byStatus: Record<ClosingStatus, number>;
  /** O que exige ação: ausente, divergente e a validar. */
  pending: number;
  /** PL somado das carteiras recebidas na data. */
  receivedNetAssets: number;
}

/** Dias corridos entre duas datas ISO; data inválida dá zero. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function buildClosing(
  date: string,
  known: KnownClass[],
  ofDay: DayPosition[],
  lastByClass: Map<string, string>,
  lastSystemDate: string | null,
): Closing {
  const byClass = new Map(ofDay.map((p) => [p.classId, p]));
  const lines: ClosingLine[] = known.map((c) => {
    const position = byClass.get(c.classId);
    if (!position) {
      const last = lastByClass.get(c.classId) ?? null;
      return {
        ...c,
        status: 'ausente' as const,
        positionId: null,
        netAssets: null,
        lastDate: last,
        daysWithout: last ? daysBetween(last, date) : null,
      };
    }
    const status: ClosingStatus = !position.reconciled
      ? 'divergente'
      : position.validated
        ? 'validada'
        : 'a_validar';
    return {
      ...c,
      status,
      positionId: position.positionId,
      netAssets: position.netAssets,
      lastDate: date,
      daysWithout: 0,
    };
  });

  // O que exige ação primeiro; dentro do mesmo status, o mais parado no topo.
  lines.sort((a, b) => {
    const oa = CLOSING_STATUSES.indexOf(a.status);
    const ob = CLOSING_STATUSES.indexOf(b.status);
    if (oa !== ob) return oa - ob;
    const da = a.daysWithout ?? -1;
    const db = b.daysWithout ?? -1;
    if (da !== db) return db - da;
    return a.fundName.localeCompare(b.fundName, 'pt-BR');
  });

  const byStatus: Record<ClosingStatus, number> = {
    ausente: 0,
    divergente: 0,
    a_validar: 0,
    validada: 0,
  };
  for (const line of lines) byStatus[line.status] += 1;

  return {
    date,
    lastSystemDate,
    lines,
    total: lines.length,
    byStatus,
    pending: byStatus.ausente + byStatus.divergente + byStatus.a_validar,
    receivedNetAssets: lines.reduce((s, l) => s + (l.netAssets ?? 0), 0),
  };
}
