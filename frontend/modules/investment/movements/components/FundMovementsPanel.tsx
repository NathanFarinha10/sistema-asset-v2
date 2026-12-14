'use client';

import { useState } from 'react';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { boletaSignal } from '@/shared/lib/boletaSignal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundMovement } from '../schemas/movements.schemas';
import { annulMovement, listMovements } from '../services/movements.service';

const load = (key: string) => listMovements(new URLSearchParams(key.split('#')[0]));

function AnnulModal({
  movement,
  onClose,
  onDone,
}: {
  movement: FundMovement;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <ActionModal
      title="Anular movimentação"
      subtitle={`${movement.sentido_nome} de ${movement.ativo} em ${formatDate(movement.data)}`}
      submitLabel="Anular movimentação"
      onSubmit={() => annulMovement(movement.id, requireReason(reason))}
      onDone={onDone}
      onClose={onClose}
    >
      <p className="text-body-md text-ink-secondary">
        A movimentação não é apagada: fica no histórico como anulada, com o motivo.
        {movement.boleta
          ? ' A boleta que ela cumpriu volta a ficar registrada (ou é cancelada, se nasceu da própria leitura do XML).'
          : ''}
      </p>
      <Field label="Motivo">
        <TextArea
          rows={3}
          maxLength={1000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </ActionModal>
  );
}

/**
 * Fundos › Carteira › Movimentações: o histórico das compras e vendas que o analista confirmou ao
 * subir a carteira (leitura do XML). Não se apaga: a anulação fica registrada, com o motivo.
 */
export function FundMovementsPanel({
  fundId,
  classId,
  canAnnul,
}: {
  fundId: string;
  classId: string;
  canAnnul: boolean;
}) {
  const [kind, setKind] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [annulled, setAnnulled] = useState(false);
  const [annulling, setAnnulling] = useState<FundMovement | null>(null);
  const [reload, setReload] = useState(0);
  const signal = boletaSignal.useVersion();

  const query = new URLSearchParams({ fundo_id: fundId, classe_id: classId });
  if (kind) query.set('sentido', kind);
  if (from) query.set('de', from);
  if (to) query.set('ate', to);
  if (annulled) query.set('anuladas', 'true');
  const remote = useRemote(`${query.toString()}#${reload}-${signal}`, load);
  const data = remote?.status === 'ready' ? remote.data : null;

  return (
    <PanelSection title="Movimentações realizadas">
      <p className="text-body-md text-ink-secondary">
        Compras e vendas que o analista confirmou ao subir a carteira, a partir da leitura do XML.
        Cada uma aponta a boleta que cumpriu, quando há.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="De">
          <DateInput value={from} onChange={(event) => setFrom(event.target.value)} />
        </Field>
        <Field label="Até">
          <DateInput value={to} onChange={(event) => setTo(event.target.value)} />
        </Field>
        <Field label="Sentido">
          <Select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="">Compras e vendas</option>
            <option value="compra">Compras</option>
            <option value="venda">Vendas</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 pb-2 text-body-md">
          <input
            type="checkbox"
            checked={annulled}
            onChange={(event) => setAnnulled(event.target.checked)}
          />
          Mostrar anuladas
        </label>
      </div>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {data ? (
        data.movimentacoes.length === 0 ? (
          <EmptyState title="Nenhuma movimentação registrada">
            As movimentações entram quando o analista confirma, na Nova Carteira, a leitura de que a
            quantidade de um ativo mudou.
          </EmptyState>
        ) : (
          <>
            {data.limitado ? (
              <p role="status" className="text-body-md text-ink-secondary">
                Há mais movimentações do que a tela mostra. Reduza o período.
              </p>
            ) : null}
            <DataTable
              caption="Movimentações realizadas do fundo"
              rows={data.movimentacoes}
              getRowKey={(row) => row.id}
              density="dense"
              columns={[
                {
                  key: 'data',
                  header: 'Data',
                  numeric: true,
                  render: (row) => formatDate(row.data),
                },
                {
                  key: 'ativo',
                  header: 'Ativo',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.instrumento_nome ?? row.ativo}</span>
                      {row.nota ? (
                        <span className="text-caption text-ink-mute">{row.nota}</span>
                      ) : null}
                    </span>
                  ),
                },
                { key: 'sentido', header: 'Sentido', render: (row) => row.sentido_nome },
                {
                  key: 'quantidade',
                  header: 'Quantidade',
                  numeric: true,
                  render: (row) => formatNumber(row.quantidade, 6),
                },
                {
                  key: 'preco',
                  header: 'Preço',
                  numeric: true,
                  render: (row) => (row.preco === null ? '—' : formatNumber(row.preco, 8)),
                },
                {
                  key: 'valor',
                  header: 'Valor',
                  numeric: true,
                  render: (row) => (row.valor === null ? '—' : formatCurrency(row.valor)),
                },
                {
                  key: 'boleta',
                  header: 'Boleta',
                  render: (row) =>
                    row.boleta ? (
                      <span className="flex flex-col">
                        <span>Cumprida</span>
                        <span className="text-caption text-ink-mute">
                          {row.boleta.origem === 'leitura_do_xml'
                            ? 'Registrada na leitura'
                            : 'Registrada antes'}
                        </span>
                      </span>
                    ) : (
                      <span className="text-ink-mute">Sem boleta</span>
                    ),
                },
                {
                  key: 'situacao',
                  header: 'Situação',
                  render: (row) =>
                    row.anulada_em ? (
                      <span className="flex flex-col">
                        <Pill>anulada</Pill>
                        <span className="text-caption text-ink-mute">{row.motivo_anulacao}</span>
                      </span>
                    ) : (
                      <Pill>confirmada</Pill>
                    ),
                },
                {
                  key: 'acoes',
                  header: '',
                  render: (row) =>
                    canAnnul && !row.anulada_em ? (
                      <Button variant="ghost" size="sm" onClick={() => setAnnulling(row)}>
                        Anular
                      </Button>
                    ) : null,
                },
              ]}
            />
          </>
        )
      ) : null}
      {annulling ? (
        <AnnulModal
          movement={annulling}
          onClose={() => setAnnulling(null)}
          onDone={() => {
            setReload((current) => current + 1);
            boletaSignal.notify();
          }}
        />
      ) : null}
    </PanelSection>
  );
}
