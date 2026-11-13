import { barWidth } from '../utils/risk';

export interface ShareBarProps {
  /** A parte do PL em %; a tabela ao lado continua sendo a informação. */
  pct: number | null | undefined;
  label: string;
}

/** Barra horizontal simples: só desenha a proporção que a tabela já mostra. */
export function ShareBar({ pct, label }: ShareBarProps) {
  return (
    <div
      role="img"
      aria-label={label}
      className="h-2 w-full min-w-24 overflow-hidden rounded-full bg-canvas-soft"
    >
      <div className="h-2 rounded-full bg-primary" style={{ width: `${barWidth(pct)}%` }} />
    </div>
  );
}
