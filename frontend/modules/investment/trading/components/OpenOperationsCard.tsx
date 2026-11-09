'use client';

import Link from 'next/link';

import { Card } from '@/shared/components/ui/Card';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import { listOperations } from '../services/trading.service';

const load = () => listOperations('situacao=em_andamento');

/** As operações em andamento na esteira, para o Dashboard Geral: onde cada uma está e até quando. */
export function OpenOperationsCard() {
  const remote = useRemote('em_andamento', load);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const rows = remote.data.operacoes;

  return (
    <Card
      title="Esteira de operações"
      description="Operações em andamento, na etapa em que estão."
      actions={
        <Link className="text-body-md text-primary underline" href="/operacao/trading/esteira">
          Abrir a esteira
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhuma operação em andamento.</p>
      ) : (
        <ul className="flex flex-col gap-2 text-body-md">
          {rows.map((op) => (
            <li key={op.id} className="flex flex-wrap justify-between gap-2">
              <Link
                className="text-ink hover:underline"
                href={`/operacao/trading/operacoes/${op.id}`}
              >
                {op.lado_nome} {op.ativo} · {op.fundo_nome}
              </Link>
              <span className="tnum text-ink-secondary">
                {formatCurrency(op.valor)} · {op.etapa_atual_nome ?? '—'}
                {op.atividade?.prazo ? (
                  <span className={op.atividade.atrasada ? 'text-overdue' : undefined}>
                    {' '}
                    · prazo {formatDate(op.atividade.prazo)}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
