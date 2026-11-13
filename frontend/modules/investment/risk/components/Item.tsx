import type { ReactNode } from 'react';

export interface ItemProps {
  term: string;
  children: ReactNode;
}

/** Um par termo e valor de uma lista de definição; o valor leva `tnum`. */
export function Item({ term, children }: ItemProps) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="micro-cap text-ink-mute">{term}</dt>
      <dd className="tnum text-body-md text-ink">{children}</dd>
    </div>
  );
}
