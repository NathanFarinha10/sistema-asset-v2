import { Check } from 'lucide-react';

import { cn } from '@/shared/utils/cn';

const labels = ['Arquivo', 'Data', 'Comparação', 'Validação', 'Publicação'];

/**
 * As etapas da carteira. Quem revisa também publica (sem aprovação de outra pessoa), então a
 * última etapa é a própria publicação. `current` é o índice da etapa em andamento; passar o
 * tamanho da lista marca tudo como concluído.
 */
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
