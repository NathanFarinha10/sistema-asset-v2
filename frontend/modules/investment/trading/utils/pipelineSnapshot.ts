import type { StageId } from './tradingView';

/** As etapas da esteira, na ordem em que acontecem. */
export const STAGE_ORDER: { id: StageId; label: string }[] = [
  { id: 'solicitacao', label: 'Solicitação' },
  { id: 'analise', label: 'Análise' },
  { id: 'pretrade', label: 'Pré-trade' },
  { id: 'aprovacao', label: 'Aprovação' },
  { id: 'ordem', label: 'Ordem' },
  { id: 'conferencia', label: 'Conferência' },
];

export const NO_STAGE_ID = 'sem_etapa';

interface StagedOperation {
  etapa_atual: string | null;
  etapa_atual_nome: string | null;
  valor: number;
  atividade: { atrasada: boolean } | null;
}

export interface StageColumn<T> {
  id: string;
  label: string;
  items: T[];
  /** Soma do valor das operações da coluna. */
  total: number;
  overdue: number;
}

/**
 * Distribui as operações pelas etapas da esteira, na ordem delas. Toda etapa conhecida vira
 * coluna (mesmo vazia); etapa desconhecida e operação sem etapa entram no fim.
 */
export function groupByStage<T extends StagedOperation>(operations: T[]): StageColumn<T>[] {
  const columns = new Map<string, StageColumn<T>>();
  const column = (id: string, label: string) => {
    let found = columns.get(id);
    if (!found) {
      found = { id, label, items: [], total: 0, overdue: 0 };
      columns.set(id, found);
    }
    return found;
  };
  for (const stage of STAGE_ORDER) column(stage.id, stage.label);

  for (const op of operations) {
    const id = op.etapa_atual ?? NO_STAGE_ID;
    const target = column(id, op.etapa_atual_nome ?? 'Sem etapa');
    target.items.push(op);
    target.total += op.valor;
    if (op.atividade?.atrasada) target.overdue += 1;
  }

  const known = new Set<string>(STAGE_ORDER.map((s) => s.id));
  const extra = [...columns.values()].filter((c) => !known.has(c.id));
  return [...STAGE_ORDER.map((s) => columns.get(s.id) as StageColumn<T>), ...extra];
}

/** Quantas operações têm a atividade da etapa atual atrasada. */
export function countOverdue(operations: StagedOperation[]): number {
  return operations.filter((op) => op.atividade?.atrasada).length;
}
