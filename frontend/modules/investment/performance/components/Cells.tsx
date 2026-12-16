import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { formatPercent } from '@/shared/utils/format';

import type { Benchmark, Comparison, PerformanceWindow } from '../schemas/performance.schemas';
import { comparisonReading, isTrimmed, partialTitle, trimTitle } from '../utils/performance';

/** O retorno da janela, com o selo gerencial e a marca "parcial" quando a série começa tarde. */
export function WindowReturn({
  item,
  seal = true,
}: {
  item: PerformanceWindow;
  /** Sem o selo, para a leitura da subclasse aberta, que é toda gerencial. */
  seal?: boolean;
}) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span
        className={item.parcial ? 'text-ink-mute' : undefined}
        title={item.parcial ? partialTitle(item) : undefined}
      >
        {formatPercent(item.retorno, 2, true)}
      </span>
      {item.parcial ? (
        <span className="text-caption text-ink-mute" title={partialTitle(item)}>
          parcial
        </span>
      ) : null}
      {seal ? <StatusSeal status="managerial" compact /> : null}
    </span>
  );
}

/** A leitura da comparação, com a marca "recortado" quando o trecho é menor que a janela. */
export function ComparisonCell({
  benchmark,
  comparison,
}: {
  benchmark: Benchmark;
  comparison: Comparison;
}) {
  return (
    <span className="flex flex-col items-end">
      <span>{comparisonReading(benchmark, comparison)}</span>
      {isTrimmed(comparison) ? (
        <span className="text-caption text-ink-mute" title={trimTitle(comparison)}>
          recortado
        </span>
      ) : null}
    </span>
  );
}
