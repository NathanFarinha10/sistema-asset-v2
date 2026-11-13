'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { LiquidityOverview, Redemption } from '../schemas/liquidity.schemas';
import { getFund } from '../services/liquidity.service';
import {
  filterRedemptions,
  isOverdueRedemption,
  kindLabel,
  SITUATION_FILTER_LABELS,
  SITUATION_FILTERS,
  situationLabel,
  sortRedemptions,
  type SituationFilter,
} from '../utils/liquidity';

import { CloseRedemptionModal } from './CloseRedemptionModal';
import { RedemptionModal } from './RedemptionModal';
import { ToneBadge } from './ToneBadge';

/** A chave (`<id>#<versão>`) leva a versão: escrever muda a versão e recarrega. */
const loadFund = (key: string) => getFund(key.split('#')[0] ?? '');

export interface RedemptionsPaneProps {
  overview: LiquidityOverview;
  fundId: string;
  filter: SituationFilter;
  canWrite: boolean;
  version: number;
  go: (change: Record<string, string | null>) => void;
  onChanged: () => void;
}

/** A fila de resgates e entradas de um fundo: lançar, liquidar e cancelar. */
export function RedemptionsPane({
  overview,
  fundId,
  filter,
  canWrite,
  version,
  go,
  onChanged,
}: RedemptionsPaneProps) {
  const known = overview.fundos.some((fund) => fund.fundo_id === fundId);
  const remote = useRemote(known ? `${fundId}#${version}` : null, loadFund);
  const fund = useLastReady(remote);
  const [creating, setCreating] = useState(false);
  const [closing, setClosing] = useState<{ mode: 'settle' | 'cancel'; row: Redemption } | null>(
    null
  );
  const today = todayIso();
  const current = fund && fund.fundo_id === fundId ? fund : null;
  const next30 = new Set(current?.proximos_30_dias ?? []);
  const rows = current ? sortRedemptions(filterRedemptions(current.resgates, filter)) : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Field label="Fundo" className="w-full max-w-md">
          <Select
            value={known ? fundId : ''}
            onChange={(event) => go({ fundo: event.target.value || null })}
          >
            <option value="">Escolha o fundo…</option>
            {overview.fundos.map((item) => (
              <option key={item.fundo_id} value={item.fundo_id}>
                {item.fundo}
                {item.resgates_previstos > 0
                  ? ` (${formatNumber(item.resgates_previstos)} previstos)`
                  : ''}
              </option>
            ))}
          </Select>
        </Field>
        {canWrite && current ? (
          <Button variant="secondary" onClick={() => setCreating(true)}>
            Lançar resgate
          </Button>
        ) : null}
      </div>

      <p className="text-caption text-ink-mute">
        A fila entra na projeção só na próxima avaliação
        {canWrite ? ': use Avaliar agora, no cabeçalho, depois de lançar ou fechar resgates.' : '.'}
      </p>

      {!known ? (
        <EmptyState title="Escolha um fundo">
          A fila de resgates e de entradas do plano de ação aparece por fundo.
        </EmptyState>
      ) : null}
      {known && !current && remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {known && !current && remote?.status !== 'error' ? (
        <LoadingSkeleton variant="table" rows={6} />
      ) : null}

      {current ? (
        <>
          <FilterChips<SituationFilter>
            label="Situação do resgate"
            value={filter}
            onChange={(nextFilter) =>
              go({ situacao: nextFilter === 'previsto' ? null : nextFilter })
            }
            options={SITUATION_FILTERS.map((id) => ({ id, label: SITUATION_FILTER_LABELS[id] }))}
          />

          <DataTable<Redemption>
            caption={`Resgates e entradas de ${current.fundo}`}
            rows={rows}
            getRowKey={(row) => row.id}
            emptyMessage="Nenhum lançamento neste filtro."
            columns={[
              { key: 'tipo', header: 'Tipo', render: (row) => kindLabel(row.tipo) },
              {
                key: 'cliente',
                header: 'Cliente',
                render: (row) => (
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {row.cliente}
                    {row.papel_id ? (
                      <span
                        className="text-caption text-ink-mute"
                        title="Este resgate aponta um cotista do cadastro de Pessoas."
                      >
                        cotista do cadastro
                      </span>
                    ) : null}
                  </span>
                ),
              },
              { key: 'pco', header: 'PCO', numeric: true, render: (row) => row.codigo_pco },
              {
                key: 'pedido',
                header: 'Pedido',
                numeric: true,
                render: (row) => formatDate(row.data_do_pedido),
              },
              {
                key: 'cotizacao',
                header: 'Cotização',
                numeric: true,
                render: (row) => formatDate(row.data_de_cotizacao),
              },
              {
                key: 'liquidacao',
                header: 'Liquidação',
                numeric: true,
                render: (row) => {
                  const overdue = isOverdueRedemption(row, today);
                  return (
                    <span className="inline-flex flex-wrap items-center justify-end gap-2">
                      <span className={overdue ? 'text-overdue' : undefined}>
                        {formatDate(row.data_de_liquidacao)}
                      </span>
                      {overdue ? <ToneBadge tone="alert">vencido</ToneBadge> : null}
                      {!overdue && next30.has(row.id) ? <Pill tone="gold">em 30 dias</Pill> : null}
                    </span>
                  );
                },
              },
              {
                key: 'cotas',
                header: 'Cotas',
                numeric: true,
                render: (row) => (row.cotas === null ? null : formatNumber(row.cotas, 6)),
              },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => (
                  <span className="inline-flex items-center gap-2">
                    {formatCurrency(row.valor)}
                    {row.resgate_total ? <Pill>total</Pill> : null}
                  </span>
                ),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => situationLabel(row.situacao),
              },
              { key: 'por', header: 'Lançado por', render: (row) => row.criado_por },
              ...(canWrite
                ? [
                    {
                      key: 'acao',
                      header: 'Ação',
                      render: (row: Redemption) =>
                        row.situacao === 'previsto' ? (
                          <span className="flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Marcar como liquidado o lançamento de ${row.cliente}`}
                              onClick={() => setClosing({ mode: 'settle', row })}
                            >
                              Liquidado
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Cancelar o lançamento de ${row.cliente}`}
                              onClick={() => setClosing({ mode: 'cancel', row })}
                            >
                              Cancelar
                            </Button>
                          </span>
                        ) : null,
                    },
                  ]
                : []),
            ]}
          />
        </>
      ) : null}

      {creating && current ? (
        <RedemptionModal fund={current} onClose={() => setCreating(false)} onDone={onChanged} />
      ) : null}
      {closing ? (
        <CloseRedemptionModal
          mode={closing.mode}
          redemption={closing.row}
          onClose={() => setClosing(null)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
