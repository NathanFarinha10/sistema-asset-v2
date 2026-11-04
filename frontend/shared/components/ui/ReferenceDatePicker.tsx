import { cn } from '@/shared/utils/cn';
import { formatDate } from '@/shared/utils/format';

export interface ReferenceDatePickerProps {
  /** Data de referência (AAAA-MM-DD), `?data=`. */
  value: string;
  /** Hoje, para saber quando avisar que a tela não está no presente. */
  today: string;
  onChange: (date: string) => void;
  /** Visão bitemporal "como sabíamos em", `?conhecido=`. `null` = como sabemos hoje. */
  knownAt?: string | null;
  onKnownAtChange?: (date: string | null) => void;
  className?: string;
}

/**
 * Data de referência da faixa da seção. Fora de hoje, uma marca dourada avisa
 * (arquitetura de páginas › Elementos globais).
 */
export function ReferenceDatePicker({
  value,
  today,
  onChange,
  knownAt = null,
  onKnownAtChange,
  className,
}: ReferenceDatePickerProps) {
  const notToday = value !== today;
  const inputClasses =
    'tnum h-8 rounded-full border bg-canvas px-3 text-button-sm text-ink focus:border-primary focus:outline-none';

  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <label className="flex items-center gap-2">
        <span className="micro-cap text-ink-mute">Data</span>
        <input
          type="date"
          value={value}
          max={today}
          onChange={(event) => event.target.value && onChange(event.target.value)}
          className={cn(inputClasses, notToday ? 'border-gold' : 'border-hairline-input')}
        />
      </label>
      {notToday ? (
        <span
          className="flex items-center gap-1.5 rounded-full bg-gold-subdued px-2 py-0.5 text-caption text-gold-ink"
          role="status"
        >
          <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
          <span className="tnum">Vendo {formatDate(value)}, não hoje</span>
          <button
            type="button"
            onClick={() => onChange(today)}
            className="cursor-pointer underline-offset-2 hover:underline"
          >
            voltar a hoje
          </button>
        </span>
      ) : null}
      {onKnownAtChange ? (
        <label className="flex items-center gap-2">
          <span className="micro-cap text-ink-mute">Como sabíamos em</span>
          <input
            type="date"
            value={knownAt ?? ''}
            max={today}
            onChange={(event) => onKnownAtChange(event.target.value || null)}
            className={cn(inputClasses, knownAt ? 'border-gold' : 'border-hairline-input')}
          />
        </label>
      ) : null}
    </div>
  );
}
