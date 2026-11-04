import type { ReactNode } from 'react';

import { Breadcrumb, type BreadcrumbItem } from './Breadcrumb';

export interface EntityHeaderProps {
  path: BreadcrumbItem[];
  name: string;
  /** Categoria, mesa e estado do dado. */
  seals?: ReactNode;
  /** A ação principal da entidade. */
  primaryAction?: ReactNode;
  secondaryActions?: ReactNode;
}

/** Caminho na cadeia, nome da entidade, selos e ação principal. */
export function EntityHeader({
  path,
  name,
  seals,
  primaryAction,
  secondaryActions,
}: EntityHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      <Breadcrumb items={path} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-display-lg text-ink-heading">{name}</h1>
          {seals ? <div className="mt-3 flex flex-wrap items-center gap-2">{seals}</div> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {secondaryActions}
          {primaryAction}
        </div>
      </div>
    </header>
  );
}
