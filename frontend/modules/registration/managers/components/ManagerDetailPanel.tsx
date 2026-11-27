'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill, type PillTone } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';
import { formatFileSize, saveBlob } from '@/shared/utils/file';

import type {
  ManagerDetail,
  ManagerDocument,
  ManagerHistory,
  Officer,
} from '../schemas/manager.schemas';
import {
  downloadManagerDocument,
  endOfficer,
  getManager,
  getManagerHistory,
  withdrawManagerDocument,
} from '../services/manager.service';
import { websiteHref } from '../utils/managerForm';
import {
  CATEGORY_LABELS,
  DOCUMENT_TYPE_LABELS,
  ISSUE_LABELS,
  OFFICER_LABELS,
  STATUS_LABELS,
  VALIDITY_LABELS,
  formatZip,
  label,
} from '../utils/managerLabels';
import { MANAGER_TABS, type ManagerTab } from '../utils/managerQuery';

import { ManagerDocumentModal } from './ManagerDocumentModal';
import { ManagerFormModal } from './ManagerFormModal';
import { OfficerDialog } from './OfficerDialog';

const loadDetail = (key: string) => getManager(key.split('#')[0]);
const loadHistory = (key: string) => getManagerHistory(key.split('#')[0]);

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const NOT_INFORMED = <span className="text-ink-mute">Não informado</span>;

const VALIDITY_TONES: Record<string, PillTone> = {
  vencido: 'overdue',
  a_vencer: 'gold',
  vigente: 'neutral',
  sem_validade: 'tag',
};

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-body-md text-destructive">
      {message}
    </p>
  );
}

/** O topo da ficha: o que identifica a gestora num relance, em qualquer aba. */
function DetailSummary({ manager }: { manager: ManagerDetail }) {
  const head = manager.responsaveis.find((o) => o.vigente && o.cargo === 'diretor_gestao');
  const classes = manager.fundos.reduce((sum, fund) => sum + fund.classes_ativas, 0);
  const facts: [string, ReactNode][] = [
    [
      'CNPJ',
      <span key="cnpj" className="tnum">
        {formatCnpj(manager.gestora.cnpj) ?? NOT_INFORMED}
      </span>,
    ],
    ['Situação', label(STATUS_LABELS, manager.cadastro.situacao)],
    [
      'Fundos geridos',
      <span key="f" className="tnum">
        {manager.fundos.length}
        <span className="text-ink-mute"> · {classes} classe(s) ativa(s)</span>
      </span>,
    ],
    ['Diretor de gestão', head?.nome ?? <span className="text-overdue">Não registrado</span>],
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
      <PendencyTags labels={manager.pendencias.map((issue) => label(ISSUE_LABELS, issue))} />
    </div>
  );
}

function SummaryTab({ manager }: { manager: ManagerDetail }) {
  const c = manager.cadastro;
  const address = [c.endereco, c.cidade && c.uf ? `${c.cidade}/${c.uf}` : (c.cidade ?? c.uf)]
    .filter(Boolean)
    .join(' · ');
  const zip = formatZip(c.cep);
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Identificação">
        <FactList
          items={[
            ['Nome', manager.gestora.nome],
            ['Razão social', c.razao_social ?? NOT_INFORMED],
            [
              'CNPJ',
              <span key="c" className="tnum">
                {formatCnpj(manager.gestora.cnpj) ?? NOT_INFORMED}
              </span>,
            ],
            ['Situação', label(STATUS_LABELS, c.situacao)],
          ]}
        />
        <p className="text-caption text-ink-mute">
          O nome e o CNPJ são da organização: mudam em{' '}
          <Link
            href="/gestao/organizacao"
            className="text-primary underline-offset-2 hover:underline"
          >
            Gestão › Organização
          </Link>
          .
        </p>
      </PanelSection>

      <PanelSection title="Regulatório">
        <FactList
          items={[
            [
              'Categoria na CVM',
              c.categoria_cvm ? label(CATEGORY_LABELS, c.categoria_cvm) : NOT_INFORMED,
            ],
            [
              'Código CVM',
              c.codigo_cvm ? (
                <span key="cvm" className="tnum">
                  {c.codigo_cvm}
                </span>
              ) : (
                <span className="text-overdue">Não informado</span>
              ),
            ],
            [
              'Código ANBIMA',
              c.codigo_anbima ? (
                <span key="anb" className="tnum">
                  {c.codigo_anbima}
                </span>
              ) : (
                NOT_INFORMED
              ),
            ],
            ['Ato de autorização', c.ato_autorizacao ?? NOT_INFORMED],
            [
              'Data da autorização',
              c.data_autorizacao ? (
                <span key="da" className="tnum">
                  {formatDate(c.data_autorizacao)}
                </span>
              ) : (
                NOT_INFORMED
              ),
            ],
            [
              'Início das atividades',
              c.inicio_atividades ? (
                <span key="ia" className="tnum">
                  {formatDate(c.inicio_atividades)}
                </span>
              ) : (
                NOT_INFORMED
              ),
            ],
          ]}
        />
      </PanelSection>

      <PanelSection title="Contato e endereço">
        <FactList
          items={[
            [
              'Site',
              c.site ? (
                <a
                  key="s"
                  href={websiteHref(c.site)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {c.site}
                </a>
              ) : (
                NOT_INFORMED
              ),
            ],
            ['E-mail', c.email ?? NOT_INFORMED],
            [
              'Telefone',
              c.telefone ? (
                <span key="t" className="tnum">
                  {c.telefone}
                </span>
              ) : (
                NOT_INFORMED
              ),
            ],
            ['Endereço', address || NOT_INFORMED],
            [
              'CEP',
              zip ? (
                <span key="z" className="tnum">
                  {zip}
                </span>
              ) : (
                NOT_INFORMED
              ),
            ],
          ]}
        />
      </PanelSection>

      {c.observacoes ? (
        <PanelSection title="Observações">
          <p className="text-body-md whitespace-pre-line text-ink">{c.observacoes}</p>
        </PanelSection>
      ) : null}
    </div>
  );
}

function OfficerRow({
  officer,
  canEdit,
  onChanged,
}: {
  officer: Officer;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = async () => {
    if (!confirming) {
      setConfirming(true);
      setError(null);
      return;
    }
    try {
      await endOfficer(officer.id);
      setConfirming(false);
      onChanged();
    } catch (failure) {
      setConfirming(false);
      setError(errorText(failure, 'O cargo não foi encerrado.'));
    }
  };
  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={officer.vigente ? 'text-ink' : 'text-ink-mute'}>
          <span className="text-body-md">{officer.nome}</span>
          <Pill className="ml-2">{label(OFFICER_LABELS, officer.cargo)}</Pill>
        </div>
        {canEdit && officer.vigente ? (
          <Button
            size="sm"
            variant={confirming ? 'destructive' : 'ghost'}
            onClick={() => void close()}
          >
            {confirming ? 'Confirmar: encerrar' : 'Encerrar'}
          </Button>
        ) : null}
      </div>
      {officer.email || officer.telefone ? (
        <span className="tnum text-caption text-ink-secondary">
          {[officer.email, officer.telefone].filter(Boolean).join(' · ')}
        </span>
      ) : null}
      <span className="tnum text-caption text-ink-mute">
        Desde {formatDate(officer.desde)}
        {officer.ate ? ` até ${formatDate(officer.ate)}` : ' · vigente'}
      </span>
      <ErrorLine message={error} />
    </li>
  );
}

function OfficersTab({
  manager,
  canEdit,
  onAdd,
  onChanged,
}: {
  manager: ManagerDetail;
  canEdit: boolean;
  onAdd: () => void;
  onChanged: () => void;
}) {
  const current = manager.responsaveis.filter((o) => o.vigente);
  const past = manager.responsaveis.filter((o) => !o.vigente);
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Responsáveis vigentes">
        {current.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum responsável registrado.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {current.map((officer) => (
              <OfficerRow
                key={officer.id}
                officer={officer}
                canEdit={canEdit}
                onChanged={onChanged}
              />
            ))}
          </ul>
        )}
        {canEdit ? (
          <div>
            <Button size="sm" onClick={onAdd}>
              Novo responsável
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {past.length > 0 ? (
        <PanelSection title="Encerrados">
          <ul className="flex flex-col gap-3">
            {past.map((officer) => (
              <OfficerRow
                key={officer.id}
                officer={officer}
                canEdit={false}
                onChanged={onChanged}
              />
            ))}
          </ul>
        </PanelSection>
      ) : null}
    </div>
  );
}

function FundsTab({ manager }: { manager: ManagerDetail }) {
  if (manager.fundos.length === 0) {
    return (
      <p className="text-body-md text-ink-mute">
        Nenhum fundo do cadastro tem esta gestora (a gestora de cada fundo se edita na ficha do
        fundo, pelo CNPJ).
      </p>
    );
  }
  return (
    <DataTable
      caption="Fundos geridos"
      rows={manager.fundos}
      getRowKey={(row) => row.id}
      columns={[
        {
          key: 'fundo',
          header: 'Fundo',
          render: (row) => (
            <Link
              href={`/cadastro/fundos?fundo=${row.id}`}
              className="text-primary underline-offset-2 hover:underline"
            >
              {row.nome}
            </Link>
          ),
        },
        { key: 'cnpj', header: 'CNPJ', numeric: true, render: (row) => formatCnpj(row.cnpj) },
        { key: 'tipo', header: 'Tipo ANBIMA', numeric: true, render: (row) => row.tipo_anbima },
        {
          key: 'classes',
          header: 'Classes ativas',
          numeric: true,
          render: (row) => row.classes_ativas,
        },
      ]}
    />
  );
}

function DocumentRow({
  doc,
  canEdit,
  onChanged,
}: {
  doc: ManagerDocument;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const withdrawn = Boolean(doc.retirado_em);

  const download = async () => {
    setState({ busy: true, error: null });
    try {
      saveBlob(await downloadManagerDocument(doc.id), doc.arquivo);
      setState({ busy: false, error: null });
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O arquivo não foi baixado.') });
    }
  };
  const withdraw = async () => {
    if ((reason ?? '').trim().length < 5) {
      setState({ busy: false, error: 'Explique o motivo, com ao menos 5 caracteres.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await withdrawManagerDocument(doc.id, (reason ?? '').trim());
      setState({ busy: false, error: null });
      setReason(null);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O documento não foi retirado.') });
    }
  };

  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={withdrawn ? 'text-ink-mute line-through' : 'text-ink'}>
          <span className="text-body-md">{doc.titulo}</span>
          <span className="ml-2 text-caption">{label(DOCUMENT_TYPE_LABELS, doc.tipo)}</span>
        </div>
        {canEdit && !withdrawn ? (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={state.busy} onClick={() => void download()}>
              Baixar
            </Button>
            {reason !== null ? null : (
              <Button size="sm" variant="ghost" onClick={() => setReason('')}>
                Retirar
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <span className="tnum flex flex-wrap items-center gap-2 text-caption text-ink-mute">
        Data {formatDate(doc.data_ref)}
        {doc.validade ? ` · validade ${formatDate(doc.validade)}` : ''} · {doc.arquivo} (
        {formatFileSize(doc.tamanho)})
        {doc.validade_situacao && doc.validade_situacao !== 'sem_validade' ? (
          <Pill tone={VALIDITY_TONES[doc.validade_situacao] ?? 'neutral'}>
            {label(VALIDITY_LABELS, doc.validade_situacao)}
          </Pill>
        ) : null}
      </span>
      <span className="text-caption text-ink-mute">
        Guardado por {doc.enviado_por ?? 'sistema'} em{' '}
        <span className="tnum">{instant(doc.enviado_em)}</span>
      </span>
      {withdrawn ? (
        <span className="text-caption text-overdue">
          Retirado por {doc.retirado_por ?? 'sistema'} em{' '}
          <span className="tnum">{instant(doc.retirado_em ?? '')}</span>
          {doc.motivo_retirada ? `: ${doc.motivo_retirada}` : ''}
        </span>
      ) : null}
      {reason !== null ? (
        <div className="flex flex-col gap-2 pt-1">
          <Field
            label="Motivo da retirada"
            hint="O arquivo continua guardado; ele só deixa de valer."
          >
            <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={state.busy}
              onClick={() => void withdraw()}
            >
              Confirmar retirada
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReason(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorLine message={state.error} />
    </li>
  );
}

function DocumentsTab({
  manager,
  canEdit,
  onAdd,
  onChanged,
}: {
  manager: ManagerDetail;
  canEdit: boolean;
  onAdd: () => void;
  onChanged: () => void;
}) {
  const active = manager.documentos.filter((d) => !d.retirado_em);
  const withdrawn = manager.documentos.filter((d) => d.retirado_em);
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Documentos">
        {active.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum documento guardado.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {active.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} canEdit={canEdit} onChanged={onChanged} />
            ))}
          </ul>
        )}
        {canEdit ? (
          <div>
            <Button size="sm" onClick={onAdd}>
              Anexar documento
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {withdrawn.length > 0 ? (
        <PanelSection title="Retirados">
          <ul className="flex flex-col gap-4">
            {withdrawn.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} canEdit={false} onChanged={onChanged} />
            ))}
          </ul>
        </PanelSection>
      ) : null}
    </div>
  );
}

function HistoryTab({ history }: { history: ManagerHistory | null }) {
  if (!history) return <LoadingSkeleton variant="page" rows={3} />;
  if (history.length === 0) {
    return <p className="text-body-md text-ink-mute">A ficha ainda não foi preenchida.</p>;
  }
  return (
    <ol className="ml-1 flex flex-col gap-4 border-l border-hairline pl-5">
      {history.map((version, i) => (
        <li key={`${version.conhecido_desde}|${i}`} className="flex flex-col gap-0.5">
          <span className="text-body-md text-ink">
            {version.razao_social ?? 'Sem razão social'} · {label(STATUS_LABELS, version.situacao)}
            {version.conhecido_ate ? <span className="text-ink-mute"> · substituída</span> : null}
          </span>
          <span className="tnum text-caption text-ink-mute">
            Valia desde {formatDate(version.vigente_desde)}
            {version.vigente_ate ? ` até ${formatDate(version.vigente_ate)}` : ''} · registrada em{' '}
            {instant(version.conhecido_desde)}
            {version.por ? ` por ${version.por}` : ''}
          </span>
          {version.codigo_cvm || version.categoria_cvm ? (
            <span className="text-caption text-ink-secondary">
              {[
                version.codigo_cvm ? `Código CVM ${version.codigo_cvm}` : null,
                version.categoria_cvm ? label(CATEGORY_LABELS, version.categoria_cvm) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export interface ManagerDetailPanelProps {
  id: string | null;
  fallbackTitle?: string;
  /** Editar a ficha, os responsáveis e os documentos (`editar_cadastro`). */
  canEdit: boolean;
  tab: ManagerTab;
  tabHref: (tab: ManagerTab) => string;
  onClose: () => void;
  /** O cadastro mudou: a lista recarrega. */
  onChanged: () => void;
}

type Dialog = 'ficha' | 'responsavel' | 'documento' | null;

/**
 * A gestora aberta sobre a lista: um resumo fixo no topo e a ficha em abas (resumo, responsáveis,
 * fundos geridos, documentos e histórico). Editar vale na hora; a versão anterior fica no histórico.
 */
export function ManagerDetailPanel({
  id,
  fallbackTitle,
  canEdit,
  tab,
  tabHref,
  onClose,
  onChanged,
}: ManagerDetailPanelProps) {
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const remote = useRemote(id ? `${id}#${version}` : null, loadDetail);
  const history = useRemote(id && tab === 'historico' ? `${id}#${version}` : null, loadHistory);
  if (!id || !remote) return null;

  const manager = remote.status === 'ready' ? remote.data : null;
  const changed = () => {
    setDialog(null);
    setVersion((v) => v + 1);
    onChanged();
  };
  const occupied = manager
    ? manager.responsaveis
        .filter((o) => o.vigente && o.cargo.startsWith('diretor_'))
        .map((o) => o.cargo)
    : [];

  return (
    <>
      <SidePanel
        title={manager?.gestora.nome ?? fallbackTitle ?? 'Gestora'}
        open
        onClose={onClose}
        footer={
          canEdit && manager ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setDialog('documento')}>Anexar documento</Button>
              <Button onClick={() => setDialog('responsavel')}>Novo responsável</Button>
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
        {manager ? (
          <div className="flex flex-col gap-5">
            <DetailSummary manager={manager} />
            <Tabs
              label="Ficha da gestora"
              activeId={tab}
              items={MANAGER_TABS.map((item) => ({
                id: item.id,
                label: item.label,
                href: tabHref(item.id),
              }))}
            />
            {tab === 'resumo' ? <SummaryTab manager={manager} /> : null}
            {tab === 'responsaveis' ? (
              <OfficersTab
                manager={manager}
                canEdit={canEdit}
                onAdd={() => setDialog('responsavel')}
                onChanged={changed}
              />
            ) : null}
            {tab === 'fundos' ? <FundsTab manager={manager} /> : null}
            {tab === 'documentos' ? (
              <DocumentsTab
                manager={manager}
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
      {dialog === 'ficha' && manager ? (
        <ManagerFormModal manager={manager} onClose={() => setDialog(null)} onSaved={changed} />
      ) : null}
      {dialog === 'responsavel' && manager ? (
        <OfficerDialog
          managerId={manager.gestora.id}
          managerName={manager.gestora.nome}
          occupied={occupied}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
      ) : null}
      {dialog === 'documento' && manager ? (
        <ManagerDocumentModal
          managerId={manager.gestora.id}
          managerName={manager.gestora.nome}
          today={todayIso()}
          onClose={() => setDialog(null)}
          onSaved={changed}
        />
      ) : null}
    </>
  );
}
