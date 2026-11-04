'use client';

import type { ReactNode } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { DESKS } from '@/shared/config/navigation';
import { formatDate } from '@/shared/utils/format';

import { useRemote } from '../hooks/useRemote';
import type { InstrumentDetail } from '../schemas/instrument.schemas';
import { getInstrument } from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  FIELD_LABELS,
  IDENTIFIER_KIND_LABELS,
  ISSUE_LABELS,
  MOLD_LABELS,
  SOURCE_LABELS,
  UNION_REASON_LABELS,
} from '../types/instrument.types';
import { formatCnpj } from '../utils/catalogQuery';

const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;
const deskLabel = (id: string) => DESKS.find((desk) => desk.id === id)?.label ?? id;

/** A chave carrega o id e o contexto (`data`, `conhecido`): `<id>?<query>`. */
const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getInstrument(id, new URLSearchParams(query));
};

function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-body-md">
      {items.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="text-ink-mute">{term}</dt>
          <dd className="text-ink">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-heading-md text-ink-heading">{title}</h3>
      {children}
    </section>
  );
}

function DetailBody({ instrument }: { instrument: InstrumentDetail }) {
  const sources = Object.entries(instrument.fontes_dos_campos);
  return (
    <div className="flex flex-col gap-8">
      {instrument.pendencias.length > 0 ? (
        <div className="flex flex-wrap gap-2" aria-label="Pendências">
          {instrument.pendencias.map((issue) => (
            <span
              key={issue}
              className="rounded-full bg-overdue-subdued px-2.5 py-0.5 text-caption text-overdue"
            >
              {label(ISSUE_LABELS, issue)}
            </span>
          ))}
        </div>
      ) : null}

      <Section title="Quem é">
        <Facts
          items={[
            ['Categoria', label(CATEGORY_LABELS, instrument.categoria)],
            ['Molde', label(MOLD_LABELS, instrument.molde)],
            ['Mesa', deskLabel(instrument.mesa)],
            [
              'Emissor (CNPJ)',
              instrument.emissor_cnpj ? (
                <span className="tnum">{formatCnpj(instrument.emissor_cnpj)}</span>
              ) : null,
            ],
            [
              'Vigente desde',
              <span key="v" className="tnum">
                {formatDate(instrument.vigente_desde)}
              </span>,
            ],
            [
              'Conhecido desde',
              <span key="c" className="tnum">
                {formatDate(instrument.conhecido_desde.slice(0, 10))}
              </span>,
            ],
          ]}
        />
      </Section>

      <Section title="Identificadores">
        <DataTable
          caption="Identificadores do instrumento"
          rows={instrument.identificadores}
          getRowKey={(row) => `${row.tipo}|${row.fonte}|${row.valor}`}
          maxHeight={280}
          emptyMessage="Nenhum identificador: a próxima carteira deste papel não casa sozinha."
          columns={[
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => label(IDENTIFIER_KIND_LABELS, row.tipo),
            },
            {
              key: 'valor',
              header: 'Valor',
              render: (row) => <span className="tnum">{row.valor}</span>,
            },
            { key: 'fonte', header: 'Fonte', render: (row) => label(SOURCE_LABELS, row.fonte) },
            {
              key: 'visto',
              header: 'Visto entre',
              numeric: true,
              render: (row) =>
                row.visto_desde
                  ? `${formatDate(row.visto_desde)} – ${formatDate(row.visto_ate)}`
                  : null,
            },
          ]}
        />
      </Section>

      <Section title="De onde vem cada campo">
        <Facts
          items={sources.map(([field, source]) => [
            label(FIELD_LABELS, field),
            <span key={field}>
              {label(SOURCE_LABELS, source.fonte)}
              {source.autor ? ` · ${source.autor}` : ''}
              <span className="tnum text-ink-mute"> · {formatDate(source.em.slice(0, 10))}</span>
            </span>,
          ])}
        />
        {instrument.id_sistema_anterior ? (
          <p className="text-caption text-ink-mute">
            Veio do sistema anterior (id{' '}
            <span className="tnum">{instrument.id_sistema_anterior}</span>).
          </p>
        ) : null}
      </Section>

      {instrument.propostas_de_uniao.length > 0 ? (
        <Section title="Propostas de união">
          <ul className="flex flex-col gap-3">
            {instrument.propostas_de_uniao.map((proposal) => (
              <li key={proposal.id} className="rounded-md border border-hairline p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-body-md font-medium text-ink">
                    {label(UNION_REASON_LABELS, proposal.motivo)}
                  </span>
                  <Pill tone={proposal.situacao === 'pendente' ? 'gold' : 'neutral'}>
                    {proposal.situacao}
                  </Pill>
                </div>
                <ul className="mt-2 flex flex-col gap-1 text-body-md">
                  {proposal.instrumentos.map((member) => (
                    <li key={member.id} className="flex items-center gap-2">
                      <span
                        className={
                          member.id === instrument.id ? 'font-medium text-ink' : 'text-ink'
                        }
                      >
                        {member.nome}
                      </span>
                      {member.id === proposal.destino_id ? <Pill>fica</Pill> : null}
                      {member.papel === 'candidato' ? (
                        <span className="text-caption text-ink-mute">destino possível</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="text-caption text-ink-mute">
            Nada se une sozinho: a decisão é do analista, no fluxo &quot;Unir ou separar
            cadastros&quot; (em construção).
          </p>
        </Section>
      ) : null}
    </div>
  );
}

export interface InstrumentDetailPanelProps {
  id: string | null;
  /** Contexto da URL (`data`, `conhecido`) para ler o instrumento na data certa. */
  contextQuery: string;
  fallbackTitle?: string;
  onClose: () => void;
}

/** O instrumento aberto sobre a lista, sem trocar de tela. */
export function InstrumentDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  onClose,
}: InstrumentDetailPanelProps) {
  const remote = useRemote(id ? `${id}?${contextQuery}` : null, loadDetail);
  if (!id || !remote) return null;

  const title = remote.status === 'ready' ? remote.data.nome : (fallbackTitle ?? 'Instrumento');
  return (
    <SidePanel title={title} open onClose={onClose}>
      {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote.status === 'ready' ? <DetailBody instrument={remote.data} /> : null}
    </SidePanel>
  );
}
