'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { LedgerEntry } from '../schemas/realEstate.schemas';
import { getLedger, reverseEvent } from '../services/realEstate.service';
import { LEDGER_KIND_LABELS, monthLabel } from '../utils/realEstateView';

import { LedgerDialog, ReasonDialog } from './PropertyDialogs';

const load = (key: string) => getLedger(key.split('|')[0]);

/** Despesa e custo saem; receita entra. */
const signed = (entry: Pick<LedgerEntry, 'tipo' | 'valor'>) =>
  entry.tipo === 'receita' ? entry.valor : -entry.valor;

/**
 * A aba Despesas do imóvel (pedido do usuário de 10/12/2026, a partir do sistema anterior): o que o
 * imóvel gastou e recebeu de fato, lançado com data, e o fluxo de caixa por mês. É o realizado:
 * não há projeção. Errou, estorna e lança de novo; nada se edita nem se apaga.
 */
export function PropertyLedger({
  propertyId,
  propertyName,
  canManage,
  onChanged,
}: {
  propertyId: string;
  propertyName: string;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${propertyId}|${version}`, load);
  const [dialog, setDialog] = useState<'lancar' | { reverse: LedgerEntry } | null>(null);

  const changed = () => {
    setDialog(null);
    setVersion((value) => value + 1);
    onChanged();
  };

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const { lancamentos, fluxo } = remote.data;
  const outflow = fluxo.total_despesas + fluxo.total_custos;

  return (
    <div className="flex flex-col gap-6">
      {canManage ? (
        <div>
          <Button variant="primary" size="sm" onClick={() => setDialog('lancar')}>
            Lançar
          </Button>
        </div>
      ) : null}

      {lancamentos.length === 0 ? (
        <EmptyState title="Nenhum lançamento neste imóvel">
          Condomínio, IPTU, reforma, ITBI e o que o imóvel render entram aqui, com a data em que o
          valor foi pago ou recebido.
        </EmptyState>
      ) : (
        <>
          <FiguresBand
            dense
            figures={[
              { label: 'Saídas', value: formatCurrency(outflow) },
              { label: 'Entradas', value: formatCurrency(fluxo.total_receitas) },
              { label: 'Saldo', value: formatCurrency(fluxo.saldo) },
              {
                label: 'Saída média por mês',
                value: formatCurrency(fluxo.saida_media_mensal),
                context: `${formatNumber(fluxo.meses.length)} ${fluxo.meses.length === 1 ? 'mês' : 'meses'}`,
              },
            ]}
          />

          <PanelSection title="Fluxo de caixa por mês">
            <DataTable
              caption="Fluxo de caixa realizado por mês"
              rows={[...fluxo.meses].reverse()}
              getRowKey={(row) => row.mes}
              density="dense"
              columns={[
                { key: 'mes', header: 'Mês', render: (row) => monthLabel(row.mes) },
                {
                  key: 'receitas',
                  header: 'Receitas',
                  numeric: true,
                  render: (row) => formatCurrency(row.receitas),
                },
                {
                  key: 'despesas',
                  header: 'Despesas',
                  numeric: true,
                  render: (row) => formatCurrency(row.despesas),
                },
                {
                  key: 'custos',
                  header: 'Custos',
                  numeric: true,
                  render: (row) => formatCurrency(row.custos),
                },
                {
                  key: 'saldo',
                  header: 'Saldo',
                  numeric: true,
                  render: (row) => formatCurrency(row.saldo),
                },
                {
                  key: 'acumulado',
                  header: 'Acumulado',
                  numeric: true,
                  render: (row) => formatCurrency(row.acumulado),
                },
              ]}
            />
          </PanelSection>

          {fluxo.por_categoria.length > 0 ? (
            <PanelSection title="Por categoria">
              <DataTable
                caption="Lançamentos por categoria"
                rows={fluxo.por_categoria}
                getRowKey={(row) => `${row.tipo}|${row.categoria}`}
                density="dense"
                columns={[
                  { key: 'categoria', header: 'Categoria', render: (row) => row.categoria },
                  { key: 'tipo', header: 'Tipo', render: (row) => LEDGER_KIND_LABELS[row.tipo] },
                  {
                    key: 'total',
                    header: 'Total',
                    numeric: true,
                    render: (row) =>
                      formatCurrency(row.tipo === 'receita' ? row.total : -row.total),
                  },
                ]}
              />
            </PanelSection>
          ) : null}

          <PanelSection title="Lançamentos">
            <ul className="flex flex-col gap-3">
              {lancamentos.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-col gap-1 rounded-lg border border-hairline p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span
                      className={
                        entry.estornado
                          ? 'text-body-md text-ink-mute line-through'
                          : 'text-body-md text-ink'
                      }
                    >
                      {entry.descricao}
                      <span className="ml-2 text-caption text-ink-mute">
                        {[LEDGER_KIND_LABELS[entry.tipo], entry.categoria]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span
                      className={`tnum text-body-md ${
                        entry.estornado
                          ? 'text-ink-mute line-through'
                          : signed(entry) < 0
                            ? 'text-negative'
                            : 'text-ink'
                      }`}
                    >
                      {formatCurrency(signed(entry))}
                    </span>
                  </div>
                  <span className="tnum text-caption text-ink-mute">
                    {formatDate(entry.data)}
                    {entry.registrado_por ? ` · ${entry.registrado_por}` : ''}
                    {entry.nota ? ` · ${entry.nota}` : ''}
                  </span>
                  {entry.estornado ? (
                    <span className="text-caption text-overdue">
                      Estornado{entry.motivo_do_estorno ? `: ${entry.motivo_do_estorno}` : ''}
                    </span>
                  ) : canManage ? (
                    <button
                      type="button"
                      className="self-start text-caption text-primary underline-offset-2 hover:underline"
                      onClick={() => setDialog({ reverse: entry })}
                    >
                      Estornar
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </PanelSection>
        </>
      )}

      {dialog === 'lancar' ? (
        <LedgerDialog
          propertyId={propertyId}
          propertyName={propertyName}
          onDone={changed}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog && dialog !== 'lancar' ? (
        <ReasonDialog
          title={`Estornar: ${dialog.reverse.descricao}`}
          subtitle={`${LEDGER_KIND_LABELS[dialog.reverse.tipo]} de ${formatCurrency(dialog.reverse.valor)} em ${formatDate(dialog.reverse.data)}. O lançamento continua na lista, riscado, e sai do fluxo.`}
          label="Motivo do estorno"
          submitLabel="Estornar"
          onSubmit={async (text) => {
            await reverseEvent(dialog.reverse.id, text);
            changed();
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
