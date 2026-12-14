'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { RichTextEditor } from '@/shared/components/ui/RichTextEditor';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { createMinute, listClasses, listMinutes } from '../services/trading.service';

import { OpinionHistory } from './OpinionPanels';

const loadMinutes = (key: string) => listMinutes(key.split('|')[0] || undefined);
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
  const [agenda, setAgenda] = useState<string | null>(null);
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
        pauta: agenda,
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
      className="max-w-3xl"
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
        <RichTextEditor label="Pauta" value={agenda} onChange={setAgenda} minHeight="16rem" />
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

type Tab = 'atas' | 'pareceres';

/**
 * Operação › Trading › Comitê e Pareceres: o histórico das atas do comitê (rascunho, fechada,
 * substituída) e dos pareceres do gestor, os dois filtráveis por fundo.
 */
export function CommitteeWorkspace() {
  const router = useRouter();
  const [fundId, setFundId] = useState('');
  const [tab, setTab] = useState<Tab>('atas');
  const funds = useRemote('fundos', loadFunds);
  const minutes = useRemote(`${fundId}|atas`, loadMinutes);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterChips
          label="Histórico"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'atas', label: 'Atas do comitê' },
            { id: 'pareceres', label: 'Pareceres do gestor' },
          ]}
        />
        <Field label="Fundo" className="w-72">
          <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
            <option value="">Todos os fundos</option>
            {funds?.status === 'ready'
              ? funds.data
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))
              : null}
          </Select>
        </Field>
      </div>

      {tab === 'pareceres' ? <OpinionHistory fundId={fundId} /> : null}

      {tab === 'atas' && minutes?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={5} />
      ) : null}
      {tab === 'atas' && minutes?.status === 'error' ? (
        <ErrorState code={minutes.code}>{minutes.message}</ErrorState>
      ) : null}
      {tab === 'atas' && minutes?.status === 'ready' ? (
        minutes.data.length === 0 ? (
          <EmptyState title={fundId ? 'Nenhuma ata deste fundo' : 'Nenhuma ata ainda'}>
            Abra uma em Nova reunião.
          </EmptyState>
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
    </div>
  );
}
