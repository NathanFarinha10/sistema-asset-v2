'use client';

import { Card } from '@/shared/components/ui/Card';
import { FactList } from '@/shared/components/ui/FactList';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';

import { listMetrics } from '../services/metrics.service';

const load = () => listMetrics();

const SEALS: Record<string, DataStatus> = {
  oficial: 'official',
  gerencial: 'managerial',
  estimado: 'estimated',
};

/**
 * Gestão › Catálogo de métricas (ADR 0008): cada número com nome, fórmula, unidade, fonte, dono,
 * o motor que o calcula e as telas que o mostram. Duas telas que mostram o mesmo número leem a
 * mesma métrica.
 */
export function MetricsCatalog() {
  const remote = useRemote('catalogo', load);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={6} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;

  return (
    <div className="flex flex-col gap-4">
      {remote.data.map((m) => (
        <Card
          key={m.id}
          title={m.nome}
          description={m.definicao}
          actions={<StatusSeal status={SEALS[m.selo]} />}
        >
          <FactList
            items={[
              ['Fórmula', m.formula],
              ['Unidade', m.unidade],
              ['Fonte', m.fonte],
              ['Dono', m.dono],
              ['Motor', <code key="motor">{m.motor}</code>],
              ['Telas', m.telas.join('; ')],
              ['Identificador', <code key="id">{m.id}</code>],
            ]}
          />
          {m.observacoes.length > 0 ? (
            <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-body-md text-ink-secondary">
              {m.observacoes.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
