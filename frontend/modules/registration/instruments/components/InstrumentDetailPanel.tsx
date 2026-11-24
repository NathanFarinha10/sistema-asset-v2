'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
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
import { PROFILE_CATEGORIES } from '../schemas/profile.schemas';
import { RECORD_TABS, type RecordTab } from '../utils/catalogQuery';

import { InstrumentDocumentsSection } from './InstrumentDocumentsSection';
import { InstrumentFormModal } from './InstrumentFormModal';
import { InstrumentOwnershipSection } from './InstrumentOwnershipSection';
import { InstrumentProfileSection } from './InstrumentProfileSection';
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

/** Só a participação societária (holding, SPE, empreendimento) tem quadro societário. */
const hasOwnership = (category: string) => category === 'participacao';

/** A aba que o instrumento não tem cai no resumo; a aba sem conteúdo não aparece. */
const showsTab = (tab: RecordTab, category: string) =>
  (tab !== 'caracteristicas' || PROFILE_CATEGORIES.includes(category)) &&
  (tab !== 'participacao' || hasOwnership(category));

/** Os identificadores mais fortes primeiro: é por eles que a pessoa reconhece o papel. */
const KIND_ORDER = ['isin', 'cetip', 'ticker', 'selic_vencimento', 'matricula', 'rotulo_fonte'];

/** O topo da ficha: o que identifica o papel num relance, em qualquer aba. */
function DetailSummary({ instrument }: { instrument: InstrumentDetail }) {
  const main = [...instrument.identificadores].sort(
    (a, b) => KIND_ORDER.indexOf(a.tipo) - KIND_ORDER.indexOf(b.tipo)
  )[0];
  const facts: [string, ReactNode][] = [
    ['Categoria', label(CATEGORY_LABELS, instrument.categoria)],
    ['Mesa', deskLabel(instrument.mesa)],
    [
      'Emissor',
      instrument.emissor_cnpj ? (
        <span className="tnum">{formatCnpj(instrument.emissor_cnpj)}</span>
      ) : (
        <span className="text-ink-mute">Sem emissor</span>
      ),
    ],
    [
      main ? label(IDENTIFIER_KIND_LABELS, main.tipo) : 'Identificador',
      main ? (
        <span className="tnum">{main.valor}</span>
      ) : (
        <span className="text-overdue">Nenhum</span>
      ),
    ],
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3">
        {facts.map(([term, value]) => (
          <div key={term} className="flex flex-col gap-0.5 rounded-md bg-canvas-soft px-3 py-2">
            <dt className="text-caption text-ink-mute">{term}</dt>
            <dd className="text-body-md text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <PendencyTags labels={instrument.pendencias.map((issue) => label(ISSUE_LABELS, issue))} />
    </div>
  );
}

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
  onChanged,
}: {
  instrument: InstrumentDetail;
  record: InstrumentRecord | null;
  canEdit: boolean;
  tab: RecordTab;
  onChanged: () => void;
}) {
  const sources = Object.entries(instrument.fontes_dos_campos);
  if (tab === 'caracteristicas' && PROFILE_CATEGORIES.includes(instrument.categoria)) {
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
    return (
      <div className="flex flex-col gap-8">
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
          <p className="text-caption text-ink-mute">
            Conhecido pelo sistema desde{' '}
            <span className="tnum">{formatDate(instrument.conhecido_desde.slice(0, 10))}</span>
            {instrument.id_sistema_anterior ? (
              <>
                ; veio do sistema anterior (id{' '}
                <span className="tnum">{instrument.id_sistema_anterior}</span>)
              </>
            ) : null}
            .
          </p>
        </PanelSection>
        {record ? <HistorySection history={record.historico} /> : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <PanelSection title="Cadastro">
        <FactList
          items={[
            ['Molde', label(MOLD_LABELS, instrument.molde)],
            [
              'Vigente desde',
              <span key="v" className="tnum">
                {formatDate(instrument.vigente_desde)}
              </span>,
            ],
            ['Observações', instrument.observacoes],
          ]}
        />
      </PanelSection>
      {record ? <UsageSection usage={record.uso} /> : null}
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
            <DetailSummary instrument={instrument} />
            <Tabs
              label="Ficha do instrumento"
              activeId={showsTab(tab, instrument.categoria) ? tab : 'resumo'}
              // A aba sem conteúdo não aparece: só a família de crédito, o imóvel e a participação
              // têm ficha própria, e só a participação tem quadro societário.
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
