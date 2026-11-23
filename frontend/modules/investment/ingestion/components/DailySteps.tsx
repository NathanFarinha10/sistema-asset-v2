import { Check } from 'lucide-react';

import { cn } from '@/shared/utils/cn';

const labels = ['XML', 'Comparação', 'Validação', 'Aprovação', 'Publicação'];

export function DailySteps({ current }: { current: number }) {
  return (
    <ol
      aria-label="Etapas da carteira"
      className="flex flex-wrap gap-x-5 gap-y-2 border-b border-hairline pb-3"
    >
      {labels.map((label, index) => (
        <li
          key={label}
          aria-current={index === current ? 'step' : undefined}
          className={cn(
            'inline-flex items-center gap-2 text-body-md',
            index === current ? 'font-semibold text-primary' : 'text-ink-secondary'
          )}
        >
          {index < current ? <Check size={16} aria-label="Concluída" /> : null}
          {label}
        </li>
      ))}
    </ol>
  );
}
