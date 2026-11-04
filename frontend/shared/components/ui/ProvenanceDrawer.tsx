'use client';

import type { ReactNode } from 'react';

import { SidePanel } from './SidePanel';
import { StatusSeal, type DataStatus } from './StatusSeal';

export interface ProvenanceEntry {
  label: string;
  value: ReactNode;
}

export interface ProvenanceDrawerProps {
  open: boolean;
  onClose: () => void;
  figureLabel: string;
  value: string;
  status: DataStatus;
  /** Fonte, arquivo, hora, regra, cálculo, quem corrigiu. */
  entries: ProvenanceEntry[];
  /** Atalho para a pendência aberta, se houver. */
  pendingLink?: ReactNode;
}

/** "De onde vem este número": abre ao clicar no selo de estado de qualquer número. */
export function ProvenanceDrawer({
  open,
  onClose,
  figureLabel,
  value,
  status,
  entries,
  pendingLink,
}: ProvenanceDrawerProps) {
  return (
    <SidePanel title="De onde vem este número" open={open} onClose={onClose}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <span className="micro-cap text-ink-mute">{figureLabel}</span>
          <div className="flex items-center gap-3">
            <span className="tnum text-figure-xl text-ink-heading">{value}</span>
            <StatusSeal status={status} />
          </div>
        </div>
        <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-4 gap-y-3 text-body-md">
          {entries.map((entry) => (
            <div key={entry.label} className="contents">
              <dt className="text-ink-mute">{entry.label}</dt>
              <dd className="tnum text-ink">{entry.value}</dd>
            </div>
          ))}
        </dl>
        {pendingLink ? (
          <div className="rounded-md bg-overdue-subdued px-4 py-3 text-body-md text-overdue">
            {pendingLink}
          </div>
        ) : null}
      </div>
    </SidePanel>
  );
}
