import { cn } from '@/shared/utils/cn';

/** Estado do dado (DESIGN.md › Estado do dado). */
export type DataStatus = 'official' | 'managerial' | 'estimated' | 'manual' | 'break';

export const DATA_STATUS_LABELS: Record<DataStatus, string> = {
  official: 'Oficial',
  managerial: 'Gerencial',
  estimated: 'Estimado',
  manual: 'Manual',
  break: 'Quebra',
};

export const DATA_STATUS_DESCRIPTIONS: Record<DataStatus, string> = {
  official: 'Reconciliado com o administrador',
  managerial: 'Só no registro da gestora, ainda sem confirmação',
  estimated: 'Calculado por modelo ou com premissa',
  manual: 'Lançado ou corrigido à mão, com autor',
  break: 'Diverge da fonte e tem pendência aberta',
};

const STATUS_CLASSES: Record<DataStatus, string> = {
  official: 'bg-success-subdued text-success',
  managerial: 'bg-primary-subdued text-primary',
  estimated: 'bg-gold-subdued text-gold-ink',
  manual: 'border border-hairline-input bg-canvas text-ink-secondary',
  break: 'bg-overdue-subdued text-overdue',
};

export interface StatusSealProps {
  status: DataStatus;
  /** Versão compacta para célula de tabela: só a inicial, com o nome no `title`. */
  compact?: boolean;
  /** Abre a gaveta de proveniência quando informado. */
  onClick?: () => void;
  className?: string;
}

export function StatusSeal({ status, compact = false, onClick, className }: StatusSealProps) {
  const label = DATA_STATUS_LABELS[status];
  const classes = cn(
    'inline-flex items-center rounded-full text-caption whitespace-nowrap',
    compact ? 'size-5 justify-center' : 'px-2 py-0.5',
    STATUS_CLASSES[status],
    onClick && 'cursor-pointer hover:opacity-80',
    className
  );
  const content = compact ? label.charAt(0) : label;
  const title = `${label}: ${DATA_STATUS_DESCRIPTIONS[status]}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={classes}
        title={title}
        aria-label={`${title}. Ver proveniência`}
      >
        {content}
      </button>
    );
  }
  return (
    <span className={classes} title={title} aria-label={compact ? title : undefined}>
      {content}
    </span>
  );
}
