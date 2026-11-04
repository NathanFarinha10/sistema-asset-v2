import { cn } from '@/shared/utils/cn';

export interface MesaOption {
  id: string;
  label: string;
}

export interface MesaSelectorProps {
  mesas: MesaOption[];
  /** `null` = todas as mesas. */
  value: string | null;
  onChange: (mesaId: string | null) => void;
  className?: string;
}

/** Seletor de mesa da faixa de Operação. O valor viaja em `?mesa=`. */
export function MesaSelector({ mesas, value, onChange, className }: MesaSelectorProps) {
  return (
    <label className={cn('flex items-center gap-2', className)}>
      <span className="micro-cap text-ink-mute">Mesa</span>
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
        className="h-8 cursor-pointer rounded-full border border-hairline-input bg-canvas px-3 text-button-sm text-ink focus:border-primary focus:outline-none"
      >
        <option value="">Todas as mesas</option>
        {mesas.map((mesa) => (
          <option key={mesa.id} value={mesa.id}>
            {mesa.label}
          </option>
        ))}
      </select>
    </label>
  );
}
