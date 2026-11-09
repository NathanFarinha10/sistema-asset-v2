'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  createMinute,
  listClasses,
  listLimits,
  listMinutes,
  setLimit,
} from '../services/trading.service';
import { parseAmount } from '../utils/tradingView';

const loadMinutes = () => listMinutes();
const loadLimits = () => listLimits();
const loadFunds = async () => {
  const classes = await listClasses();
  const funds = new Map(classes.map((c) => [c.fundo_id, c.fundo_nome]));
  return [...funds].map(([id, name]) => ({ id, name }));
};

function NewMinuteModal({
  open,
  onClose,
  today,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
}) {
  const router = useRouter();
  const funds = useRemote(open ? 'fundos' : null, loadFunds);
  const [fundId, setFundId] = useState('');
  const [date, setDate] = useState(today);
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [state, setState] = useState<{ sending: boolean; error: string | null }>({
    sending: false,
    error: null,
  });

  const submit = async () => {
    setState({ sending: true, error: null });
    try {
      const id = await createMinute({
        fundo_id: fundId,
        data_reuniao: date,
        titulo: title.trim(),
        pauta: agenda.trim() || null,
      });
      router.push(`/operacao/trading/comite/${id}`);
    } catch (error) {
      setState({
        sending: false,
        error: error instanceof Error ? error.message : 'Não foi possível abrir a ata.',
      });
    }
  };

  return (
    <Modal
      title="Nova reunião"
      subtitle="A ata nasce em rascunho; os itens, os votos e o ESG entram na página dela."
      open={open}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!fundId || !title.trim() || !date || state.sending}
            onClick={() => void submit()}
          >
            Abrir ata
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Fundo">
          <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
            <option value="">Escolha…</option>
            {funds?.status === 'ready'
              ? funds.data.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))
              : null}
          </Select>
        </Field>
        <Field label="Data da reunião">
          <DateInput value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        <Field label="Título">
          <TextInput value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <Field label="Pauta">
          <TextArea rows={3} value={agenda} onChange={(event) => setAgenda(event.target.value)} />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export function NewMinuteButton({ today }: { today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Nova reunião
      </Button>
      {open ? <NewMinuteModal open onClose={() => setOpen(false)} today={today} /> : null}
    </>
  );
}

function LimitForm({ onSaved, today }: { onSaved: () => void; today: string }) {
  const funds = useRemote('fundos', loadFunds);
  const [fundId, setFundId] = useState('');
  const [pct, setPct] = useState('');
  const [start, setStart] = useState(today);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ sending: boolean; error: string | null }>({
    sending: false,
    error: null,
  });
  const value = parseAmount(pct);

  const submit = async () => {
    if (value === null) return;
    setState({ sending: true, error: null });
    try {
      await setLimit({ fundo_id: fundId, limite_pct: value, inicio: start, motivo: reason.trim() });
      setPct('');
      setReason('');
      setState({ sending: false, error: null });
      onSaved();
    } catch (error) {
      setState({
        sending: false,
        error: error instanceof Error ? error.message : 'Não foi possível gravar a alçada.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <Field label="Fundo">
          <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
            <option value="">Escolha…</option>
            {funds?.status === 'ready'
              ? funds.data.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))
              : null}
          </Select>
        </Field>
        <Field label="Alçada (% do PL)">
          <TextInput
            inputMode="decimal"
            className="tnum"
            value={pct}
            onChange={(event) => setPct(event.target.value)}
          />
        </Field>
        <Field label="A partir de">
          <DateInput value={start} onChange={(event) => setStart(event.target.value)} />
        </Field>
      </div>
      <Field label="Motivo (decisão que definiu)">
        <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button
          variant="secondary"
          disabled={!fundId || value === null || reason.trim().length < 5 || state.sending}
          onClick={() => void submit()}
        >
          Gravar alçada
        </Button>
      </div>
    </div>
  );
}

/**
 * Operação › Trading › Comitê: as atas (rascunho, fechada, substituída), quanto de cada uma já
 * aprovou operação, e a alçada de cada fundo.
 */
export function CommitteeWorkspace({
  canSetLimit,
  today,
}: {
  canSetLimit: boolean;
  today: string;
}) {
  const router = useRouter();
  const minutes = useRemote('atas', loadMinutes);
  const [limitsVersion, setLimitsVersion] = useState(0);
  const limits = useRemote(`alcadas|${limitsVersion}`, loadLimits);

  return (
    <div className="flex flex-col gap-6">
      {minutes?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
      {minutes?.status === 'error' ? (
        <ErrorState code={minutes.code}>{minutes.message}</ErrorState>
      ) : null}
      {minutes?.status === 'ready' ? (
        minutes.data.length === 0 ? (
          <EmptyState title="Nenhuma ata ainda">Abra uma em Nova reunião.</EmptyState>
        ) : (
          <DataTable
            caption="Atas do comitê"
            rows={minutes.data}
            getRowKey={(row) => row.id}
            onRowClick={(row) => router.push(`/operacao/trading/comite/${row.id}`)}
            columns={[
              {
                key: 'reuniao',
                header: 'Reunião',
                numeric: true,
                render: (row) => formatDate(row.data_reuniao),
              },
              {
                key: 'ata',
                header: 'Ata',
                render: (row) => (
                  <span className="flex flex-col">
                    <span>
                      {row.titulo}
                      {row.versao > 1 ? ` (v${row.versao})` : ''}
                    </span>
                    <span className="text-caption text-ink-mute">{row.fundo_nome}</span>
                  </span>
                ),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => (
                  <span className="flex flex-wrap gap-1">
                    <Pill>{row.decisao_nome ?? row.situacao_nome}</Pill>
                    {row.situacao === 'substituida' ? <Pill>Substituída</Pill> : null}
                    {row.sistema_anterior ? <Pill tone="gold">Sistema anterior</Pill> : null}
                  </span>
                ),
              },
              {
                key: 'itens',
                header: 'Operações aprovadas',
                numeric: true,
                render: (row) =>
                  `${formatNumber(row.itens_usados)} de ${formatNumber(row.itens)} usadas`,
              },
              {
                key: 'valor',
                header: 'Valor máximo',
                numeric: true,
                render: (row) => formatCurrency(row.valor_total),
              },
              { key: 'esg', header: 'ESG', numeric: true, render: (row) => row.esg_resumo },
            ]}
          />
        )
      ) : null}

      <Card
        title="Alçada por fundo"
        description="Acima deste % do PL a aprovação exige a ata do comitê. Sem linha, vale o padrão. Uma alçada nova não apaga a anterior: vale a mais recente a partir da data."
      >
        <div className="flex flex-col gap-4">
          {limits?.status === 'error' ? <ErrorState>{limits.message}</ErrorState> : null}
          {limits?.status === 'ready' ? (
            <>
              <p className="text-body-md text-ink-secondary">
                Padrão: <span className="tnum">{formatNumber(limits.data.padrao_pct, 2)}%</span> do
                PL (decisão de 09/11/2026).
              </p>
              {limits.data.alcadas.length > 0 ? (
                <DataTable
                  caption="Alçadas definidas"
                  rows={limits.data.alcadas}
                  getRowKey={(row) => row.id}
                  columns={[
                    { key: 'fundo', header: 'Fundo', render: (row) => row.fundo_nome },
                    {
                      key: 'pct',
                      header: 'Alçada',
                      numeric: true,
                      render: (row) => `${formatNumber(row.limite_pct, 2)}%`,
                    },
                    {
                      key: 'inicio',
                      header: 'A partir de',
                      numeric: true,
                      render: (row) => formatDate(row.inicio),
                    },
                    {
                      key: 'motivo',
                      header: 'Motivo',
                      render: (row) => (
                        <span className="flex flex-col">
                          <span>{row.motivo}</span>
                          <span className="text-caption text-ink-mute">
                            {row.registrado_por ?? 'Sem autor'}
                          </span>
                        </span>
                      ),
                    },
                  ]}
                />
              ) : null}
            </>
          ) : null}
          {canSetLimit ? (
            <LimitForm today={today} onSaved={() => setLimitsVersion((v) => v + 1)} />
          ) : null}
        </div>
      </Card>
    </div>
  );
}
