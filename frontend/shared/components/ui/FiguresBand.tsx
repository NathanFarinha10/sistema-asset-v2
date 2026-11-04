import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

import { StatusSeal, type DataStatus } from './StatusSeal';

export interface Figure {
  label: string;
  /** Valor já formatado; a tela não calcula (ADR 0008). */
  value: string;
  context?: ReactNode;
  status?: DataStatus;
}

export interface FiguresBandProps {
  figures: Figure[];
  onFigureStatusClick?: (figure: Figure) => void;
  className?: string;
}

/** Faixa de números-chave da página de entidade (`card-figures`). */
export function FiguresBand({ figures, onFigureStatusClick, className }: FiguresBandProps) {
  return (
    // Os cartões crescem para ocupar a linha toda: nenhuma sobra vazia na última linha.
    // A margem negativa esconde as bordas da última coluna e da última linha.
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-hairline bg-canvas shadow-level-1',
        className
      )}
    >
      <dl className="-mr-px -mb-px flex flex-wrap">
        {figures.map((figure) => (
          <div
            key={figure.label}
            className="flex min-w-0 flex-1 basis-[10.5rem] flex-col gap-2 border-r border-b border-hairline p-5"
          >
            <dt className="flex items-center justify-between gap-2">
              <span className="micro-cap text-ink-mute">{figure.label}</span>
              {figure.status ? (
                <StatusSeal
                  status={figure.status}
                  onClick={onFigureStatusClick ? () => onFigureStatusClick(figure) : undefined}
                />
              ) : null}
            </dt>
            <dd className="tnum text-figure-xl text-ink-heading">{figure.value}</dd>
            {figure.context ? (
              <dd className="tnum text-caption text-ink-mute">{figure.context}</dd>
            ) : null}
          </div>
        ))}
      </dl>
    </div>
  );
}
