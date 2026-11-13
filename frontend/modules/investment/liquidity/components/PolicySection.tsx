'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { Policy } from '../schemas/liquidity.schemas';
import { formatPct, sortPolicies } from '../utils/liquidity';

import { PolicyModal } from './PolicyModal';

export interface PolicySectionProps {
  fundId: string;
  fundName: string;
  policies: Policy[];
  canWrite: boolean;
  onChanged: () => void;
}

/** A política de caixa vigente e o histórico; definir uma nova encerra a anterior. */
export function PolicySection({
  fundId,
  fundName,
  policies,
  canWrite,
  onChanged,
}: PolicySectionProps) {
  const [open, setOpen] = useState(false);

  return (
    <section aria-label="Política de caixa" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-heading-md text-ink-heading">Política de caixa</h4>
        {canWrite ? (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Definir política
          </Button>
        ) : null}
      </div>

      <DataTable<Policy>
        caption="Política de caixa vigente e histórico"
        rows={sortPolicies(policies)}
        getRowKey={(policy) => policy.id}
        maxHeight={280}
        emptyMessage="Nenhuma política definida: o fundo está sem política de caixa."
        columns={[
          {
            key: 'minimo',
            header: 'Caixa mínimo',
            numeric: true,
            render: (policy) => (
              <span className="inline-flex items-center gap-2">
                {formatPct(policy.caixa_minimo_pct)}
                {policy.vigencia_ate === null ? <Pill>vigente</Pill> : null}
              </span>
            ),
          },
          {
            key: 'manual',
            header: 'Caixa de hoje manual',
            numeric: true,
            render: (policy) =>
              policy.caixa_manual === null || policy.caixa_manual === undefined
                ? null
                : formatCurrency(policy.caixa_manual),
          },
          {
            key: 'plano',
            header: 'Considera o plano',
            render: (policy) => (policy.considerar_plano ? 'sim' : 'não'),
          },
          { key: 'nota', header: 'Nota', render: (policy) => policy.nota },
          {
            key: 'origem',
            header: 'Origem',
            render: (policy) =>
              policy.origem === 'sistema_anterior' ? 'sistema anterior' : 'manual',
          },
          {
            key: 'vigencia',
            header: 'Vigência',
            numeric: true,
            render: (policy) =>
              `${formatDate(policy.vigencia_desde)} – ${policy.vigencia_ate ? formatDate(policy.vigencia_ate) : 'vigente'}`,
          },
          { key: 'por', header: 'Por', render: (policy) => policy.por },
        ]}
      />

      {open ? (
        <PolicyModal
          fundId={fundId}
          fundName={fundName}
          onClose={() => setOpen(false)}
          onDone={onChanged}
        />
      ) : null}
    </section>
  );
}
