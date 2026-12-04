'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';

import type { ProviderDetail, ProviderHistory } from '../schemas/provider.schemas';
import { getProvider, getProviderHistory } from '../services/provider.service';
import { ROLE_LABELS, STATUS_LABELS, label } from '../utils/providerLabels';
import { PROVIDER_TABS, type ProviderTab } from '../utils/providerQuery';

import { ContactDialog } from './ContactDialog';
import { ContractDialog } from './ContractDialog';
import { ProviderDocumentModal } from './ProviderDocumentModal';
import { ProviderFormModal } from './ProviderFormModal';
import {
  ContactsTab,
  ContractsTab,
  DocumentsTab,
  FundsTab,
  SummaryTab,
  liveContracts,
} from './ProviderTabs';

const loadDetail = (key: string) => getProvider(key.split('#')[0]);
const loadHistory = (key: string) => getProviderHistory(key.split('#')[0]);

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** O topo da ficha: o que identifica o prestador num relance, em qualquer aba. */
function DetailSummary({ provider }: { provider: ProviderDetail }) {
  const facts: [string, React.ReactNode][] = [
    [
      'CNPJ',
      <span key="cnpj" className="tnum">
        {formatCnpj(provider.prestador.cnpj)}
      </span>,
    ],
    ['Situação', label(STATUS_LABELS, provider.cadastro.situacao)],
    [
      'Fundos atendidos',
      <span key="f" className="tnum">
        {provider.fundos.length}
      </span>,
    ],
    [
      'Contratos em vigor',
      <span key="c" className="tnum">
        {liveContracts(provider)}
      </span>,
    ],
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-3">
        {facts.map(([term, value]) => (
          <div
            key={term}
            className="flex min-w-0 flex-col gap-0.5 rounded-md bg-canvas-soft px-3 py-2"
          >
            <dt className="text-caption text-ink-mute">{term}</dt>
            <dd className="truncate text-body-md text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {provider.prestador.funcoes.length > 0 ? (
        <div className="flex flex-wrap gap-2" aria-label="Funções nos fundos">
          {provider.prestador.funcoes.map((role) => (
            <Pill key={role}>{label(ROLE_LABELS, role)}</Pill>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function HistoryTab({ history }: { history: ProviderHistory | null }) {
  if (!history) return <LoadingSkeleton variant="page" rows={3} />;
  if (history.length === 0) {
    return <p className="text-body-md text-ink-mute">A ficha ainda não foi preenchida.</p>;
  }
  return (
    <ol className="ml-1 flex flex-col gap-4 border-l border-hairline pl-5">
      {history.map((version, i) => (
        <li key={`${version.conhecido_desde}|${i}`} className="flex flex-col gap-0.5">
          <span className="text-body-md text-ink">
            {version.nome ?? version.razao_social ?? 'Sem nome de uso'} ·{' '}
            {label(STATUS_LABELS, version.situacao)}
            {version.conhecido_ate ? <span className="text-ink-mute"> · substituída</span> : null}
          </span>
          <span className="tnum text-caption text-ink-mute">
            Valia desde {formatDate(version.vigente_desde)}
            {version.vigente_ate ? ` até ${formatDate(version.vigente_ate)}` : ''} · registrada em{' '}
            {instant(version.conhecido_desde)}
            {version.por ? ` por ${version.por}` : ''}
          </span>
          {version.codigo_cvm ? (
            <span className="text-caption text-ink-secondary">Código CVM {version.codigo_cvm}</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export interface ProviderDetailPanelProps {
  /** O CNPJ do prestador aberto (só dígitos). */
  cnpj: string | null;
  fallbackTitle?: string;
  /** Editar a ficha, os contatos, os contratos e os documentos (`editar_cadastro`). */
  canEdit: boolean;
  tab: ProviderTab;
  tabHref: (tab: ProviderTab) => string;
  onClose: () => void;
  /** O cadastro mudou: a lista recarrega. */
  onChanged: () => void;
}

type Dialog = 'ficha' | 'contato' | 'contrato' | 'documento' | null;

/**
 * O prestador aberto sobre a lista: um resumo fixo no topo e a ficha em abas (resumo, contatos,
 * contratos, fundos atendidos, documentos e histórico). Editar vale na hora; a versão anterior fica
 * no histórico.
 */
export function ProviderDetailPanel({
  cnpj,
  fallbackTitle,
  canEdit,
  tab,
  tabHref,
  onClose,
  onChanged,
}: ProviderDetailPanelProps) {
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const remote = useRemote(cnpj ? `${cnpj}#${version}` : null, loadDetail);
  const history = useRemote(cnpj && tab === 'historico' ? `${cnpj}#${version}` : null, loadHistory);
  if (!cnpj || !remote) return null;

  const provider = remote.status === 'ready' ? remote.data : null;
  const changed = () => {
    setDialog(null);
    setVersion((v) => v + 1);
    onChanged();
  };

  return (
    <>
      <SidePanel
        title={provider?.prestador.nome ?? fallbackTitle ?? 'Prestador'}
        open
        onClose={onClose}
        footer={
          canEdit && provider ? (
            <div className="flex justify-end">
              <Button variant="primary" onClick={() => setDialog('ficha')}>
                Editar ficha
              </Button>
            </div>
          ) : null
        }
      >
        {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
        {remote.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}
        {provider ? (
          <div className="flex flex-col gap-5">
            <DetailSummary provider={provider} />
            <Tabs
              label="Ficha do prestador"
              activeId={tab}
              items={PROVIDER_TABS.map((item) => ({
                id: item.id,
                label: item.label,
                href: tabHref(item.id),
              }))}
            />
            {tab === 'resumo' ? <SummaryTab provider={provider} /> : null}
            {tab === 'contatos' ? (
              <ContactsTab
                provider={provider}
                canEdit={canEdit}
                onAdd={() => setDialog('contato')}
                onChanged={changed}
              />
            ) : null}
            {tab === 'contratos' ? (
              <ContractsTab
                provider={provider}
                canEdit={canEdit}
                onAdd={() => setDialog('contrato')}
                onChanged={changed}
              />
            ) : null}
            {tab === 'fundos' ? <FundsTab provider={provider} /> : null}
            {tab === 'documentos' ? (
              <DocumentsTab
                provider={provider}
                canEdit={canEdit}
                onAdd={() => setDialog('documento')}
                onChanged={changed}
              />
            ) : null}
            {tab === 'historico' ? (
              <HistoryTab history={history?.status === 'ready' ? history.data : null} />
            ) : null}
          </div>
        ) : null}
      </SidePanel>
      {dialog === 'ficha' && provider ? (
        <ProviderFormModal provider={provider} onClose={() => setDialog(null)} onSaved={changed} />
      ) : null}
      {dialog === 'contato' && provider ? (
        <ContactDialog
          cnpj={provider.prestador.cnpj}
          providerName={provider.prestador.nome}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
      ) : null}
      {dialog === 'contrato' && provider ? (
        <ContractDialog
          cnpj={provider.prestador.cnpj}
          providerName={provider.prestador.nome}
          roles={provider.prestador.funcoes}
          funds={provider.fundos}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
      ) : null}
      {dialog === 'documento' && provider ? (
        <ProviderDocumentModal
          cnpj={provider.prestador.cnpj}
          providerName={provider.prestador.nome}
          today={todayIso()}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
      ) : null}
    </>
  );
}
