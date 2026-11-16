import { cn } from '@/shared/utils/cn';

import { markLabel, markTone, type MarkTone } from '../utils/prices';

/** Atraso e quebra usam terracota (`overdue`), nunca vermelho; o manual é acento dourado. */
const TONE_CLASSES: Record<MarkTone, string> = {
  alert: 'border border-transparent bg-overdue-subdued font-medium text-overdue',
  accent: 'border border-transparent bg-gold-subdued font-medium text-gold-ink',
  muted: 'border border-transparent text-ink-mute',
};

export interface MarkBadgeProps {
  mark: string;
}

/** O selo de uma marca do preço. Marca desconhecida aparece pelo código, em tom neutro. */
export function MarkBadge({ mark }: MarkBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-caption whitespace-nowrap',
        TONE_CLASSES[markTone(mark)]
      )}
    >
      {markLabel(mark)}
    </span>
  );
}

/** As marcas de um ativo, lado a lado. */
export function MarkList({ marks }: { marks: string[] }) {
  if (marks.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center justify-start gap-1">
      {marks.map((mark) => (
        <MarkBadge key={mark} mark={mark} />
      ))}
    </span>
  );
}
