'use client';

import Link from 'next/link';
import { useState } from 'react';

import { ActionModal } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { OpinionSummary } from '../schemas/trading.schemas';
import { listClasses, listOpinions, requestOpinion } from '../services/trading.service';

export const OPINION_ROUTE = '/operacao/trading/comite/parecer';

export type OpinionOrigin =
  { kind: 'boleta'; id: string } | { kind: 'operation'; id: string } | { kind: 'fund' };

const loadFunds = async () => {
  const classes = await listClasses();
  const funds = new Map(classes.map((c) => [c.fundo_id, c.fundo_nome]));
  return [...funds].map(([id, name]) => ({ id, name }));
};

const loadOpinions = (key: string) => {
  const [fundId, boletaId, operationId] = key.split('|');
  return listOpinions({
    fundId: fundId || undefined,
    boletaId: boletaId || undefined,
    operationId: operationId || undefined,
  });
};

/**
 * Pede o parecer do gestor (`solicitar_parecer_gestor`): sobre uma boleta, sobre uma operação da
 * esteira ou solto, de um fundo. O gestor escreve e assina; o pedido fica na lista de Comitê e
 * Pareceres.
 */
export function RequestOpinionButton({
  origin,
  subject,
  onDone,
  variant = 'secondary',
  size,
  label = 'Solicitar parecer do gestor',
}: {
  origin: OpinionOrigin;
  subject?: string;
  onDone?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm';
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const funds = useRemote(open && origin.kind === 'fund' ? 'fundos' : null, loadFunds);
  const [fundId, setFundId] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');

  const submit = async () => {
    if (origin.kind === 'fund' && !fundId) throw new Error('Escolha o fundo do parecer.');
    await requestOpinion({
      fundo_id: origin.kind === 'fund' ? fundId : null,
      boleta_id: origin.kind === 'boleta' ? origin.id : null,
      operacao_id: origin.kind === 'operation' ? origin.id : null,
      titulo: title.trim() || null,
      observacao: note.trim() || null,
    });
    return { message: 'Parecer pedido. O gestor o escreve e assina em Comitê e Pareceres.' };
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        aria-label={subject ? `${label}: ${subject}` : label}
        onClick={(event) => {
          event.stopPropagation();
          setTitle('');
          setNote('');
          setOpen(true);
        }}
      >
        {label}
      </Button>
      {open ? (
        <ActionModal
          title="Solicitar parecer do gestor"
          subtitle={subject}
          submitLabel="Pedir parecer"
          onSubmit={submit}
          onDone={() => onDone?.()}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            O parecer do gestor é um documento livre, assinado só por ele. Aqui você abre o pedido;
            o gestor escreve o texto e assina.
          </p>
          {origin.kind === 'fund' ? (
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
          ) : null}
          <Field label="Título" hint="Opcional: sem título, o parecer leva o nome da origem.">
            <TextInput
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>
          <Field label="O que o gestor deve avaliar">
            <TextArea
              rows={4}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

const STATUS_TONE: Record<OpinionSummary['situacao'], 'gold' | undefined> = {
  solicitado: 'gold',
  assinado: undefined,
  cancelado: undefined,
};

function OpinionTable({ rows, showFund }: { rows: OpinionSummary[]; showFund: boolean }) {
  return (
    <DataTable
      caption="Pareceres do gestor"
      rows={rows}
      getRowKey={(row) => row.id}
      columns={[
        {
          key: 'pedido',
          header: 'Pedido em',
          numeric: true,
          render: (row) => formatDate(row.solicitado_em.slice(0, 10)),
        },
        {
          key: 'titulo',
          header: 'Parecer',
          render: (row) => (
            <span className="flex flex-col">
              <Link
                href={`${OPINION_ROUTE}/${row.id}`}
                className="text-primary hover:underline"
                onClick={(event) => event.stopPropagation()}
              >
                {row.titulo}
              </Link>
              {showFund ? (
                <span className="text-caption text-ink-mute">{row.fundo_nome}</span>
              ) : null}
            </span>
          ),
        },
        {
          key: 'origem',
          header: 'Origem',
          render: (row) =>
            row.operacao
              ? `Operação: ${row.operacao.lado_nome} ${row.operacao.ativo}`
              : row.boleta
                ? `Boleta: ${row.boleta.descricao}`
                : 'Avulso',
        },
        {
          key: 'situacao',
          header: 'Situação',
          render: (row) => <Pill tone={STATUS_TONE[row.situacao]}>{row.situacao_nome}</Pill>,
        },
        {
          key: 'assinatura',
          header: 'Assinado por',
          render: (row) =>
            row.assinado_por ? (
              <span className="flex flex-col">
                <span>{row.assinado_por}</span>
                {row.assinado_em ? (
                  <span className="tnum text-caption text-ink-mute">
                    {formatDate(row.assinado_em.slice(0, 10))}
                  </span>
                ) : null}
              </span>
            ) : (
              '—'
            ),
        },
      ]}
    />
  );
}

/** Os pareceres de uma operação ou de uma boleta; some quando não há nenhum. */
export function OpinionList({
  filter,
  version = 0,
  title,
}: {
  filter: { boletaId?: string; operationId?: string };
  version?: number;
  title: string;
}) {
  const remote = useRemote(
    `|${filter.boletaId ?? ''}|${filter.operationId ?? ''}|${version}`,
    loadOpinions
  );
  if (!remote || remote.status === 'loading') return null;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote.data.length === 0) return null;
  return (
    <Card title={title}>
      <OpinionTable rows={remote.data} showFund={false} />
    </Card>
  );
}

/** O histórico de pareceres do gestor, filtrável por fundo (Comitê e Pareceres). */
export function OpinionHistory({ fundId, version = 0 }: { fundId: string; version?: number }) {
  const remote = useRemote(`${fundId}|||${version}`, loadOpinions);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote.data.length === 0) {
    return (
      <EmptyState title="Nenhum parecer neste filtro">
        O parecer do gestor é pedido a partir de uma boleta, de uma operação ou em Solicitar parecer
        do gestor.
      </EmptyState>
    );
  }
  return <OpinionTable rows={remote.data} showFund />;
}
