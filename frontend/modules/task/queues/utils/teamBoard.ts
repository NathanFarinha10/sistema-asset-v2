import type { QueueItem, QueueSummary } from '../schemas/queue.schemas';

export type DeadlineBand = QueueItem['faixa_prazo'];

/** As faixas de prazo na ordem em que se leem: do mais urgente ao sem prazo. */
export const BANDS: { id: DeadlineBand; label: string }[] = [
  { id: 'atrasado', label: 'Atrasado' },
  { id: 'hoje', label: 'Hoje' },
  { id: 'proximos_dias', label: 'Próximos dias' },
  { id: 'depois', label: 'Depois' },
  { id: 'sem_prazo', label: 'Sem prazo' },
];

export const NO_OWNER_LABEL = 'Na fila, sem dono';

export interface PersonLoad {
  key: string;
  name: string;
  total: number;
  overdue: number;
  bands: Record<DeadlineBand, number>;
}

const emptyBands = (): Record<DeadlineBand, number> => ({
  atrasado: 0,
  hoje: 0,
  proximos_dias: 0,
  depois: 0,
  sem_prazo: 0,
});

/**
 * Agrupa os itens abertos por responsável, com a contagem por faixa de prazo. Sem responsável
 * vira "Na fila, sem dono". Ordena por atrasados e depois por total (desc), depois por nome.
 */
export function groupByPerson(items: QueueItem[]): PersonLoad[] {
  const groups = new Map<string, PersonLoad>();
  for (const item of items) {
    const key = item.responsavel?.id ?? '__sem_dono__';
    let load = groups.get(key);
    if (!load) {
      load = {
        key,
        name: item.responsavel?.nome ?? NO_OWNER_LABEL,
        total: 0,
        overdue: 0,
        bands: emptyBands(),
      };
      groups.set(key, load);
    }
    load.total += 1;
    load.bands[item.faixa_prazo] += 1;
    if (item.atrasado) load.overdue += 1;
  }
  return [...groups.values()].sort(
    (a, b) => b.overdue - a.overdue || b.total - a.total || a.name.localeCompare(b.name, 'pt-BR')
  );
}

export interface TeamTotals {
  open: number;
  queued: number;
  withSomeone: number;
  overdue: number;
  /** A maior espera entre as áreas (não se faz média de médias); nulo se nenhuma informou. */
  maxWaitDays: number | null;
}

/** Contagens do topo a partir do resumo por área. A espera média fica por área, como a API entrega. */
export function summarizeAreas(areas: QueueSummary[]): TeamTotals {
  let queued = 0;
  let withSomeone = 0;
  let overdue = 0;
  let maxWait: number | null = null;
  for (const area of areas) {
    queued += area.na_fila;
    withSomeone += area.com_alguem;
    overdue += area.atrasados;
    if (area.espera_max_dias !== null) maxWait = Math.max(maxWait ?? 0, area.espera_max_dias);
  }
  return { open: queued + withSomeone, queued, withSomeone, overdue, maxWaitDays: maxWait };
}

/** Largura em % de um valor contra o maior da escala; nunca passa de 100. */
export function widthPercent(value: number, scale: number): number {
  if (scale <= 0 || value <= 0) return 0;
  return Math.min(100, (value / scale) * 100);
}
