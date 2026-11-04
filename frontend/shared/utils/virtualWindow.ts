export interface VirtualWindowInput {
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  rowCount: number;
  overscan?: number;
}

export interface VirtualWindow {
  start: number;
  end: number;
  offsetTop: number;
  totalHeight: number;
}

/**
 * Quais linhas desenhar numa lista virtualizada de altura fixa. `end` é exclusivo.
 * `offsetTop` é o espaço vazio antes da primeira linha desenhada.
 */
export function computeVirtualWindow({
  scrollTop,
  viewportHeight,
  rowHeight,
  rowCount,
  overscan = 8,
}: VirtualWindowInput): VirtualWindow {
  const totalHeight = rowCount * rowHeight;
  if (rowCount === 0 || rowHeight <= 0) {
    return { start: 0, end: 0, offsetTop: 0, totalHeight };
  }
  const firstVisible = Math.floor(Math.max(0, scrollTop) / rowHeight);
  const visibleCount = Math.ceil(viewportHeight / rowHeight);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(rowCount, firstVisible + visibleCount + overscan);
  return { start, end, offsetTop: start * rowHeight, totalHeight };
}
