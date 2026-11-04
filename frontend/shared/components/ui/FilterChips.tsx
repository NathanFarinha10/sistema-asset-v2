'use client';

import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

export interface FilterChipOption<Id extends string> {
  id: Id;
  label: string;
  /** Contagem já calculada pela API; a tela não conta. */
  count?: number | null;
}

export interface FilterChipsProps<Id extends string> {
  options: FilterChipOption<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  /** Nome do grupo para leitor de tela ("Filtrar por pendência"). */
  label: string;
}

/** Filtro de escolha única em pílulas, com a contagem de cada opção (`aria-pressed`). */
export function FilterChips<Id extends string>({
  options,
  value,
  onChange,
  label,
}: FilterChipsProps<Id>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              'flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 text-button-sm transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              active
                ? 'border-primary bg-primary-subdued text-primary'
                : 'border-hairline-input bg-canvas text-ink-secondary hover:bg-canvas-soft'
            )}
          >
            {option.label}
            {option.count !== undefined && option.count !== null ? (
              <span className="tnum text-caption">{formatNumber(option.count)}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
