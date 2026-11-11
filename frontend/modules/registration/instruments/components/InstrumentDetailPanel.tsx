'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { DESKS } from '@/shared/config/navigation';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';

import type { InstrumentDetail, InstrumentRecord } from '../schemas/instrument.schemas';
import { endInstrument, getInstrument, getInstrumentRecord } from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  FIELD_LABELS,
  IDENTIFIER_KIND_LABELS,
  ISSUE_LABELS,
  MOLD_LABELS,
  SOURCE_LABELS,
} from '../types/instrument.types';

import { InstrumentFormModal } from './InstrumentFormModal';
import {
  HistorySection,
  IdentifierEditor,
  MergeModal,
  MergesSection,
  ProposalsSection,
  UsageSection,
} from './InstrumentRecordSections';

const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;
const deskLabel = (id: string) => DESKS.find((desk) => desk.id === id)?.label ?? id;

/** A chave carrega o id, o contexto (`data`, `conhecido`) e a versão: `<id>?<query>#<n>`. */
const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('#')[0].split('?');
  return getInstrument(id, new URLSearchParams(query));
};
const loadRecord = (key: string) => getInstrumentRecord(key.split('#')[0]);

function DetailBody({
  instrument,
  record,
  canEdit,
  onChanged,
}: {
  instrument: InstrumentDetail;
  record: InstrumentRecord | null;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const sources = Object.entries(instrument.fontes_dos_campos);
  return (
    <div className="flex flex-col gap-8">
      <PendencyTags labels={instrument.pendencias.map((issue) => label(ISSUE_LABELS, issue))} />

      <PanelSection title="Quem é">
        <FactList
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
            ['Observações', instrument.observacoes],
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
      </PanelSection>

      {record ? (
        <IdentifierEditor
          instrumentId={instrument.id}
          identifiers={record.identificadores}
          canEdit={canEdit}
          onChanged={onChanged}
        />
      ) : (
        <PanelSection title="Identificadores">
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
            ]}
          />
        </PanelSection>
      )}

      <ProposalsSection instrument={instrument} canEdit={canEdit} onChanged={onChanged} />
      {record ? <MergesSection merges={record.unioes} canEdit={canEdit} /> : null}

      <PanelSection title="De onde vem cada campo">
        <FactList
          items={sources.map(([field, source]) => [
            label(FIELD_LABELS, field),
            <span key={field}>
              {label(SOURCE_LABELS, source.fonte)}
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
      </PanelSection>

      {record ? <UsageSection usage={record.uso} /> : null}
      {record ? <HistorySection history={record.historico} /> : null}
    </div>
  );
}

export interface InstrumentDetailPanelProps {
  id: string | null;
  /** Contexto da URL (`data`, `conhecido`) para ler o instrumento na data certa. */
  contextQuery: string;
  fallbackTitle?: string;
  /** Editar o cadastro (`editar_cadastro`). */
  canEdit: boolean;
  onClose: () => void;
  /** O cadastro mudou: a lista recarrega. */
  onChanged: () => void;
}

/**
 * O instrumento aberto sobre a lista, sem trocar de tela: quem é, os identificadores, as
 * propostas e uniões, a fonte de cada campo, onde é usado e o histórico. Editar vale na hora;
 * unir e separar abrem pedido de aprovação.
 */
export function InstrumentDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  canEdit,
  onClose,
  onChanged,
}: InstrumentDetailPanelProps) {
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<'editar' | 'unir' | null>(null);
  const [ending, setEnding] = useState<{ confirm: boolean; error: string | null }>({
    confirm: false,
    error: null,
  });
  const remote = useRemote(id ? `${id}?${contextQuery}#${version}` : null, loadDetail);
  const record = useRemote(id ? `${id}#${version}` : null, loadRecord);
  if (!id || !remote) return null;

  const instrument = remote.status === 'ready' ? remote.data : null;
  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const manual = record?.status === 'ready' && record.data.criado_a_mao;
  const end = async () => {
    if (!ending.confirm) {
      setEnding({ confirm: true, error: null });
      return;
    }
    try {
      await endInstrument(id);
      setEnding({ confirm: false, error: null });
      onChanged();
      onClose();
    } catch (error) {
      setEnding({
        confirm: false,
        error: error instanceof Error ? error.message : 'O cadastro não foi encerrado.',
      });
    }
  };
  return (
    <>
      <SidePanel
        title={instrument?.nome ?? fallbackTitle ?? 'Instrumento'}
        open
        onClose={onClose}
        footer={
          canEdit && instrument ? (
            <div className="flex flex-col gap-2">
              {ending.error ? (
                <p role="alert" className="text-body-md text-destructive">
                  {ending.error}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                {manual ? (
                  <Button
                    variant={ending.confirm ? 'destructive' : 'ghost'}
                    onClick={() => void end()}
                  >
                    {ending.confirm ? 'Confirmar: encerrar o cadastro' : 'Encerrar cadastro'}
                  </Button>
                ) : null}
                <Button onClick={() => setDialog('unir')}>Unir a outro cadastro</Button>
                <Button variant="primary" onClick={() => setDialog('editar')}>
                  Editar
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
        {remote.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}
        {instrument ? (
          <DetailBody
            instrument={instrument}
            record={record?.status === 'ready' ? record.data : null}
            canEdit={canEdit}
            onChanged={changed}
          />
        ) : null}
      </SidePanel>
      {dialog === 'editar' && instrument ? (
        <InstrumentFormModal
          instrument={instrument}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed();
          }}
        />
      ) : null}
      {dialog === 'unir' && instrument ? (
        <MergeModal instrument={instrument} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}
