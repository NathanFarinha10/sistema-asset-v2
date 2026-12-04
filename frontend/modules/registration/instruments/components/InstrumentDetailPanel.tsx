'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';

import type { InstrumentDetail, InstrumentRecord } from '../schemas/instrument.schemas';
import { endInstrument, getInstrument, getInstrumentRecord } from '../services/instrument.service';
import { IDENTIFIER_KIND_LABELS, ISSUE_LABELS, SOURCE_LABELS } from '../types/instrument.types';
import { RECORD_TABS, type RecordTab } from '../utils/catalogQuery';

import { InstrumentDocumentsSection } from './InstrumentDocumentsSection';
import { InstrumentFormModal } from './InstrumentFormModal';
import { InstrumentOwnershipSection } from './InstrumentOwnershipSection';
import { InstrumentProfileSection } from './InstrumentProfileSection';
import { InstrumentSummarySection } from './InstrumentSummarySection';
import {
  HistorySection,
  IdentifierEditor,
  MergeModal,
  MergesSection,
  ProposalsSection,
} from './InstrumentRecordSections';

const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;

/** A chave carrega o id, o contexto (`data`, `conhecido`) e a versão: `<id>?<query>#<n>`. */
const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('#')[0].split('?');
  return getInstrument(id, new URLSearchParams(query));
};
const loadRecord = (key: string) => getInstrumentRecord(key.split('#')[0]);

/** Só a participação societária (holding, SPE, empreendimento) tem quadro societário. */
const hasOwnership = (category: string) => category === 'participacao';

/** A aba que o instrumento não tem cai no resumo; a aba sem conteúdo não aparece. */
const showsTab = (tab: RecordTab, category: string) =>
  tab !== 'participacao' || hasOwnership(category);

function ReadOnlyIdentifiers({ instrument }: { instrument: InstrumentDetail }) {
  return (
    <PanelSection title="Identificadores">
      <DataTable
        caption="Identificadores do instrumento"
        rows={instrument.identificadores}
        getRowKey={(row) => `${row.tipo}|${row.fonte}|${row.valor}`}
        maxHeight={280}
        emptyMessage="Nenhum identificador: a próxima carteira deste papel não casa sozinha."
        columns={[
          { key: 'tipo', header: 'Tipo', render: (row) => label(IDENTIFIER_KIND_LABELS, row.tipo) },
          {
            key: 'valor',
            header: 'Valor',
            render: (row) => <span className="tnum">{row.valor}</span>,
          },
          { key: 'fonte', header: 'Fonte', render: (row) => label(SOURCE_LABELS, row.fonte) },
        ]}
      />
    </PanelSection>
  );
}

/**
 * A ficha em abas (pedido do usuário de 16/11/2026: a ficha corrida misturava tudo). O resumo
 * diz quem é o papel e onde é usado; identificadores e uniões ficam juntos, porque são a
 * identidade; a origem de cada campo e o histórico ficam por último.
 */
function DetailBody({
  instrument,
  record,
  canEdit,
  tab,
  tabHref,
  onChanged,
}: {
  instrument: InstrumentDetail;
  record: InstrumentRecord | null;
  canEdit: boolean;
  tab: RecordTab;
  tabHref: (tab: RecordTab) => string;
  onChanged: () => void;
}) {
  if (tab === 'caracteristicas') {
    return (
      <InstrumentProfileSection
        instrumentId={instrument.id}
        instrumentName={instrument.nome}
        canEdit={canEdit}
      />
    );
  }
  if (tab === 'participacao' && hasOwnership(instrument.categoria)) {
    return (
      <InstrumentOwnershipSection
        instrumentId={instrument.id}
        instrumentName={instrument.nome}
        canEdit={canEdit}
      />
    );
  }
  if (tab === 'documentos') {
    return (
      <InstrumentDocumentsSection
        instrumentId={instrument.id}
        instrumentName={instrument.nome}
        canEdit={canEdit}
      />
    );
  }
  if (tab === 'identificadores') {
    return (
      <div className="flex flex-col gap-8">
        {record ? (
          <IdentifierEditor
            instrumentId={instrument.id}
            identifiers={record.identificadores}
            canEdit={canEdit}
            onChanged={onChanged}
          />
        ) : (
          <ReadOnlyIdentifiers instrument={instrument} />
        )}
        <ProposalsSection instrument={instrument} canEdit={canEdit} onChanged={onChanged} />
        {record ? <MergesSection merges={record.unioes} canEdit={canEdit} /> : null}
      </div>
    );
  }
  if (tab === 'historico') {
    return record ? <HistorySection history={record.historico} /> : null;
  }
  return (
    <InstrumentSummarySection
      instrument={instrument}
      characteristicsHref={tabHref('caracteristicas')}
    />
  );
}

export interface InstrumentDetailPanelProps {
  id: string | null;
  /** Contexto da URL (`data`, `conhecido`) para ler o instrumento na data certa. */
  contextQuery: string;
  fallbackTitle?: string;
  /** Editar o cadastro (`editar_cadastro`). */
  canEdit: boolean;
  /** A aba da ficha (`?ficha=`) e o endereço de cada aba. */
  tab: RecordTab;
  tabHref: (tab: RecordTab) => string;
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
  tab,
  tabHref,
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
          <div className="flex flex-col gap-5">
            <PendencyTags
              labels={instrument.pendencias.map((issue) => label(ISSUE_LABELS, issue))}
            />
            <Tabs
              label="Ficha do instrumento"
              activeId={showsTab(tab, instrument.categoria) ? tab : 'resumo'}
              // A aba sem conteúdo não aparece: só a participação tem quadro societário.
              items={RECORD_TABS.filter((item) => showsTab(item.id, instrument.categoria)).map(
                (item) => ({
                  id: item.id,
                  label: item.label,
                  href: tabHref(item.id),
                })
              )}
            />
            <DetailBody
              instrument={instrument}
              record={record?.status === 'ready' ? record.data : null}
              canEdit={canEdit}
              tab={tab}
              tabHref={tabHref}
              onChanged={changed}
            />
          </div>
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
