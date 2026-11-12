'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import {
  fileInconsistencySchema,
  singleDetailSchema,
  type BreakDetail,
  type BreakEvent,
} from '../schemas/reconciliation.schemas';
import { getBreak } from '../services/reconciliation.service';
import {
  classLabel,
  eventLabel,
  formatByUnit,
  formatInstant,
  formatPrecise,
  investigationHref,
  ROUTE,
  sourceLabel,
  ticketReference,
} from '../utils/reconciliation';

import { BreakActions } from './BreakActions';

/** A chave leva o id e a versão: `<id>#<n>`. */
const loadBreak = (key: string) => getBreak(key.split('#')[0]);

const SITUATION_TEXT = { aberta: 'Aberta', justificada: 'Justificada', resolvida: 'Resolvida' };

function Figure({
  title,
  seal,
  children,
}: {
  title: string;
  seal: DataStatus;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-hairline p-3">
      <span className="micro-cap text-ink-mute">{title}</span>
      <span className="tnum text-heading-md text-ink-heading">{children}</span>
      <span>
        <StatusSeal status={seal} />
      </span>
    </div>
  );
}

function Detail({ quebra }: { quebra: BreakDetail }) {
  if (quebra.tipo === 'arquivo_inconsistente') {
    const parsed = fileInconsistencySchema.safeParse(quebra.detalhes);
    if (!parsed.success) return null;
    return (
      <PanelSection title="O arquivo não fecha consigo mesmo">
        <p className="text-body-md text-ink">{parsed.data.conta}</p>
        <DataTable
          caption="Carteiras do administrador que não fecham"
          rows={parsed.data.carteiras}
          getRowKey={(row) => `${row.data}|${row.fonte}`}
          maxHeight={280}
          columns={[
            {
              key: 'data',
              header: 'Data',
              numeric: true,
              render: (row) => formatDate(row.data),
            },
            { key: 'fonte', header: 'Fonte', render: (row) => sourceLabel(row.fonte) },
            {
              key: 'diferenca',
              header: 'Diferença',
              numeric: true,
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {formatByUnit(row.diferenca, 'valor')}
                  <StatusSeal status="break" compact />
                </span>
              ),
            },
          ]}
        />
      </PanelSection>
    );
  }
  return null;
}

function HistoryItem({ event }: { event: BreakEvent }) {
  const reference = event.tipo === 'chamado' ? ticketReference(event.dados) : null;
  return (
    <li className="flex flex-col text-body-md">
      <span className="text-ink">{eventLabel(event.tipo)}</span>
      {reference ? (
        <span className="tnum text-caption text-ink-secondary">Referência: {reference}</span>
      ) : null}
      {event.nota ? <span className="text-caption text-ink-secondary">{event.nota}</span> : null}
      <span className="text-caption text-ink-mute">
        {event.por ?? 'Sistema'} · <span className="tnum">{formatInstant(event.em)}</span>
      </span>
    </li>
  );
}

export interface BreakPanelProps {
  id: string;
  causes: { id: string; nome: string }[];
  canWrite: boolean;
  onClose: () => void;
  /** A quebra mudou: a lista e as contagens recarregam. */
  onChanged: () => void;
}

/** A quebra aberta sobre a lista: livro × administrador, fatos, causa, ações e histórico. */
export function BreakPanel({ id, causes, canWrite, onClose, onChanged }: BreakPanelProps) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}#${version}`, loadBreak);
  const quebra = useLastReady(remote);

  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };

  const single = quebra ? singleDetailSchema.safeParse(quebra.detalhes) : null;
  const pending = Boolean(quebra?.pedido_de_justificativa_id);

  return (
    <SidePanel title={quebra ? quebra.rotulo : 'Quebra'} open onClose={onClose}>
      <div className="flex flex-col gap-8">
        {!quebra && remote?.status === 'loading' ? (
          <LoadingSkeleton variant="table" rows={5} />
        ) : null}
        {remote?.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}

        {quebra ? (
          <>
            <PanelSection title="Livro × administrador">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Figure title="Livro" seal="managerial">
                  {formatByUnit(quebra.livro, quebra.unidade)}
                </Figure>
                <Figure title="Administrador" seal="official">
                  {formatByUnit(quebra.administrador, quebra.unidade)}
                </Figure>
                <Figure title="Diferença" seal="break">
                  {formatByUnit(quebra.diferenca, quebra.unidade)}
                </Figure>
              </div>
              <p className="text-caption text-ink-mute">
                Diferença = administrador − livro.
                {quebra.em_reais !== null ? (
                  <>
                    {' '}
                    Em reais: <span className="tnum">{formatByUnit(quebra.em_reais, 'valor')}</span>
                    .
                  </>
                ) : null}
              </p>
            </PanelSection>

            <PanelSection title="Fatos">
              <FactList
                items={[
                  ['Tipo', quebra.tipo_nome],
                  ['Fundo › classe', classLabel(quebra.fundo, quebra.classe)],
                  [
                    'Instrumento',
                    quebra.instrumento_id ? (
                      <Link
                        key="i"
                        className="text-primary underline-offset-2 hover:underline"
                        href={`/cadastro/instrumentos?pendencia=todos&instrumento=${quebra.instrumento_id}`}
                      >
                        {quebra.instrumento ?? quebra.rotulo}
                      </Link>
                    ) : null,
                  ],
                  [
                    'Desde',
                    <span key="d" className="tnum">
                      {formatDate(quebra.desde)}
                    </span>,
                  ],
                  [
                    'Até',
                    <span key="a" className="tnum">
                      {formatDate(quebra.ate)}
                    </span>,
                  ],
                  [
                    'Ocorrências',
                    <span key="o" className="tnum">
                      {formatPrecise(quebra.ocorrencias)}
                    </span>,
                  ],
                  ['Situação', SITUATION_TEXT[quebra.situacao]],
                  [
                    'Carteira conferida',
                    single && single.success ? (
                      <span key="c" className="tnum">
                        {formatDate(single.data.data)} · {sourceLabel(single.data.fonte)}
                      </span>
                    ) : null,
                  ],
                  [
                    'Aberta em',
                    <span key="ab" className="tnum">
                      {formatInstant(quebra.aberta_em)}
                    </span>,
                  ],
                  [
                    'Fechada em',
                    quebra.fechada_em ? (
                      <span key="f" className="tnum">
                        {formatInstant(quebra.fechada_em)}
                        {quebra.fechada_por ? ` · ${quebra.fechada_por}` : ''}
                      </span>
                    ) : null,
                  ],
                  ['Nota do fechamento', quebra.nota_do_fechamento],
                ]}
              />
            </PanelSection>

            <Detail quebra={quebra} />

            <PanelSection title="Causa">
              {quebra.causa_nome ? (
                <p className="text-body-md text-ink">
                  {quebra.causa_nome}
                  {quebra.apontada_por ? (
                    <span className="text-ink-mute"> · apontada por {quebra.apontada_por}</span>
                  ) : null}
                  {quebra.observacao_da_causa ? (
                    <span className="block text-ink-mute">{quebra.observacao_da_causa}</span>
                  ) : null}
                </p>
              ) : (
                <p className="text-body-md text-ink-mute">Sem causa apontada.</p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  className="text-body-md text-primary underline-offset-2 hover:underline"
                  href={investigationHref(ROUTE, quebra.classe_id, quebra.ate)}
                >
                  Investigar esta data
                </Link>
                {pending ? <Pill tone="gold">aguardando aprovação</Pill> : null}
              </div>
            </PanelSection>

            {quebra.situacao === 'aberta' ? (
              <p className="text-body-md text-ink-mute">
                A quebra fecha sozinha como resolvida quando o lançamento certo entra no livro e a
                reconciliação roda de novo.
              </p>
            ) : null}

            {pending ? (
              <PanelSection title="Pedido de justificativa">
                <p className="text-body-md text-ink-mute">
                  Há um pedido aguardando a aprovação de outra pessoa.
                </p>
                <Link
                  href="/atividades/aprovacoes"
                  className="text-body-md text-primary underline-offset-2 hover:underline"
                >
                  Abrir Aprovações
                </Link>
              </PanelSection>
            ) : null}

            {canWrite && quebra.situacao === 'aberta' ? (
              <BreakActions
                quebra={quebra}
                causes={causes}
                pendingRequest={pending}
                onDone={changed}
              />
            ) : null}

            <PanelSection title="Histórico">
              {quebra.historico.length === 0 ? (
                <p className="text-body-md text-ink-mute">Nenhum evento registrado.</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {quebra.historico.map((event, index) => (
                    <HistoryItem key={`${event.em}|${index}`} event={event} />
                  ))}
                </ol>
              )}
            </PanelSection>
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
