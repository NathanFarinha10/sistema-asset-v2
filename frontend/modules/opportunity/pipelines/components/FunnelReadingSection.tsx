'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatPercent } from '@/shared/utils/format';

import type { Area } from '../schemas/pipeline.schemas';
import { getReading } from '../services/pipeline.service';

const loadReading = (key: string) => getReading(key.split('#')[0] as Area);

const days = (value: number | null) =>
  value === null
    ? '—'
    : `${value.toLocaleString('pt-BR', { maximumFractionDigits: value < 10 ? 1 : 0 })} dias`;

/**
 * Como o funil anda (pedido do usuário de 17/11/2026): o tempo médio em cada etapa, quantas
 * estão nela agora, a taxa de sucesso das encerradas e os motivos de perda. Tudo vem calculado da
 * API, a partir do histórico de etapas; a tela não refaz conta.
 */
export function FunnelReadingSection({ area, version }: { area: Area; version: number }) {
  const remote = useRemote(`${area}#${version}`, loadReading);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const r = remote.data;
  return (
    <section aria-labelledby="leitura-funil" className="flex flex-col gap-4">
      <h2 id="leitura-funil" className="text-heading-md text-ink-heading">
        Como o funil anda
      </h2>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
        <DataTable
          caption="Tempo médio em cada etapa"
          rows={r.etapas}
          getRowKey={(row) => row.id}
          emptyMessage="Sem histórico ainda."
          columns={[
            { key: 'etapa', header: 'Etapa', render: (row) => row.nome },
            {
              key: 'dias',
              header: 'Tempo médio',
              numeric: true,
              render: (row) => days(row.dias_medios),
            },
            {
              key: 'passagens',
              header: 'Passaram',
              numeric: true,
              render: (row) => String(row.passagens),
            },
            {
              key: 'agora',
              header: 'Estão agora',
              numeric: true,
              render: (row) => String(row.agora),
            },
          ]}
        />
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-caption text-ink-mute">Taxa de sucesso das encerradas</span>
            <span className="tnum text-heading-lg text-ink-heading">
              {r.taxa_sucesso === null ? '—' : formatPercent(r.taxa_sucesso, 0)}
            </span>
            <span className="tnum text-caption text-ink-mute">
              {r.sucesso} com sucesso, {r.perda} perdidas ou descartadas
            </span>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-caption text-ink-mute">Motivos de perda</span>
            {r.motivos_perda.length === 0 ? (
              <p className="text-body-md text-ink-mute">Nenhuma perda registrada.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {r.motivos_perda.map((m) => (
                  <li key={m.motivo} className="flex justify-between gap-3 text-body-md">
                    <span>{m.motivo}</span>
                    <span className="tnum text-ink-secondary">{m.quantidade}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
