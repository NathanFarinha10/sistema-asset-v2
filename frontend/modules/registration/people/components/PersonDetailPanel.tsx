'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type {
  PersonDetail,
  PersonDocument,
  PersonHistory,
  PersonOptions,
  PersonRoleEntry,
} from '../schemas/person.schemas';
import {
  downloadPersonDocument,
  endPerson,
  endRole,
  getPerson,
  getPersonHistory,
  withdrawPersonDocument,
} from '../services/person.service';
import {
  DOCUMENT_TYPE_LABELS,
  INVESTOR_PROFILE_LABELS,
  KIND_LABELS,
  KYC_LABELS,
  PENDENCY_LABELS,
  RISK_LABELS,
  ROLE_LABELS,
  SOURCE_LABELS,
  SUITABILITY_LABELS,
  label,
} from '../utils/personLabels';

import { KycBadge } from './KycBadge';
import { PersonDocumentModal } from './PersonDocumentModal';
import { PersonFormModal } from './PersonFormModal';
import { RoleDialog } from './RoleDialog';

const loadDetail = (key: string) => getPerson(key.split('#')[0]);
const loadHistory = (key: string) => getPersonHistory(key.split('#')[0]);

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const today = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const formatSize = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} KB`;

/** Baixa o arquivo pela API (com o cookie) e entrega ao navegador. */
async function saveFile(id: string, name: string) {
  const blob = await downloadPersonDocument(id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-body-md text-destructive">
      {message}
    </p>
  );
}

function PersonLink({
  id,
  name,
  onOpen,
}: {
  id: string;
  name: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(id)}
      className="cursor-pointer text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {name ?? 'Pessoa sem nome'}
    </button>
  );
}

function RolesSection({
  person,
  canEdit,
  onOpenPerson,
  onAdd,
  onChanged,
}: {
  person: PersonDetail;
  canEdit: boolean;
  onOpenPerson: (id: string) => void;
  onAdd: () => void;
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = async (role: PersonRoleEntry) => {
    if (confirming !== role.id) {
      setConfirming(role.id);
      setError(null);
      return;
    }
    try {
      await endRole(role.id);
      setConfirming(null);
      onChanged();
    } catch (failure) {
      setConfirming(null);
      setError(errorText(failure, 'O papel não foi encerrado.'));
    }
  };
  return (
    <PanelSection title="Papéis">
      {person.papeis.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum papel atribuído a esta pessoa.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {person.papeis.map((role) => {
            const active = !role.ate;
            return (
              <li
                key={role.id}
                className="flex items-start justify-between gap-3 border-l-2 border-hairline pl-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className={active ? 'text-body-md text-ink' : 'text-body-md text-ink-mute'}>
                    <Pill>{label(ROLE_LABELS, role.papel)}</Pill>
                    {role.detalhe ? <span className="ml-2">{role.detalhe}</span> : null}
                  </span>
                  {role.fundo ? (
                    <span className="text-caption text-ink-mute">
                      Fundo: {role.fundo.nome ?? 'sem nome'}
                      {role.classe ? ` › ${role.classe.nome ?? 'classe sem nome'}` : ''}
                    </span>
                  ) : null}
                  {role.papel === 'cotista' && (role.distribuidor || role.conta) ? (
                    <span className="text-caption text-ink-mute">
                      {role.distribuidor
                        ? `via ${role.distribuidor.nome ?? 'distribuidor sem nome'}`
                        : 'via distribuidor não informado'}
                      {role.conta ? (
                        <>
                          {' · conta '}
                          <span className="tnum">{role.conta}</span>
                        </>
                      ) : null}
                    </span>
                  ) : null}
                  {role.papel === 'cotista' && (role.perfil_investidor || role.suitability) ? (
                    <span className="text-caption text-ink-mute">
                      {role.perfil_investidor
                        ? `Perfil ${label(INVESTOR_PROFILE_LABELS, role.perfil_investidor).toLowerCase()}`
                        : null}
                      {role.perfil_investidor && role.suitability ? ' · ' : null}
                      {role.suitability
                        ? `suitability ${label(SUITABILITY_LABELS, role.suitability).toLowerCase()}`
                        : null}
                      {role.suitability && role.suitability_data ? (
                        <span className="tnum"> em {formatDate(role.suitability_data)}</span>
                      ) : null}
                    </span>
                  ) : null}
                  {role.de_quem ? (
                    <span className="text-caption text-ink-mute">
                      Contato de:{' '}
                      <PersonLink
                        id={role.de_quem.id}
                        name={role.de_quem.nome}
                        onOpen={onOpenPerson}
                      />
                    </span>
                  ) : null}
                  <span className="tnum text-caption text-ink-mute">
                    Desde {formatDate(role.desde)}
                    {role.ate ? ` até ${formatDate(role.ate)}` : ' · vigente'}
                    {role.origem ? ` · ${label(SOURCE_LABELS, role.origem)}` : ''}
                  </span>
                </div>
                {canEdit && active ? (
                  <Button
                    size="sm"
                    variant={confirming === role.id ? 'destructive' : 'ghost'}
                    onClick={() => void close(role)}
                  >
                    {confirming === role.id ? 'Confirmar: encerrar' : 'Encerrar'}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <ErrorLine message={error} />
      {canEdit ? (
        <div>
          <Button size="sm" onClick={onAdd}>
            Atribuir papel
          </Button>
        </div>
      ) : null}
    </PanelSection>
  );
}

function DocumentRow({
  doc,
  canEdit,
  onChanged,
}: {
  doc: PersonDocument;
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
      await saveFile(doc.id, doc.arquivo.nome);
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
      await withdrawPersonDocument(doc.id, (reason ?? '').trim());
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
        {canEdit ? (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={state.busy} onClick={() => void download()}>
              Baixar
            </Button>
            {withdrawn || reason !== null ? null : (
              <Button size="sm" variant="ghost" onClick={() => setReason('')}>
                Retirar
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <span className="tnum text-caption text-ink-mute">
        Data {formatDate(doc.data_ref)}
        {doc.validade ? ` · validade ${formatDate(doc.validade)}` : ''} · {doc.arquivo.nome} (
        {formatSize(doc.arquivo.tamanho)})
      </span>
      <span className="text-caption text-ink-mute">
        Guardado por {doc.guardado_por ?? 'carga inicial'} em{' '}
        <span className="tnum">{instant(doc.guardado_em)}</span>
      </span>
      {withdrawn ? (
        <span className="text-caption text-overdue">
          Retirado por {doc.retirado_por ?? 'sistema'} em{' '}
          <span className="tnum">{instant(doc.retirado_em ?? '')}</span>
          {doc.motivo_da_retirada ? `: ${doc.motivo_da_retirada}` : ''}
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
              Confirmar: retirar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setReason(null);
                setState({ busy: false, error: null });
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorLine message={state.error} />
    </li>
  );
}

function RegistrySection({ person }: { person: PersonDetail }) {
  const registry = person.no_cadastro;
  if (person.tipo !== 'pj' || !registry) return null;
  const empty = !registry.emissor && !registry.fundo && registry.prestador_de.length === 0;
  if (empty) return null;
  const linkClass = 'text-primary underline-offset-2 hover:underline';
  return (
    <PanelSection title="No cadastro">
      <ul className="flex flex-col gap-2 text-body-md text-ink">
        {registry.emissor ? (
          <li>
            Também é emissor:{' '}
            <Link className={linkClass} href={`/cadastro/emissores?emissor=${registry.emissor.id}`}>
              {registry.emissor.nome ?? 'ver emissor'}
            </Link>
          </li>
        ) : null}
        {registry.fundo ? (
          <li>
            É fundo da casa:{' '}
            <Link className={linkClass} href={`/cadastro/fundos?fundo=${registry.fundo.id}`}>
              {registry.fundo.nome}
            </Link>
          </li>
        ) : null}
        {registry.prestador_de.map((provider) => (
          <li key={provider.fundo_id}>
            Presta serviço ao fundo{' '}
            <Link className={linkClass} href={`/cadastro/fundos?fundo=${provider.fundo_id}`}>
              {provider.fundo}
            </Link>
            {provider.servicos.length > 0 ? (
              <span className="text-ink-mute"> ({provider.servicos.join(', ')})</span>
            ) : null}
          </li>
        ))}
      </ul>
    </PanelSection>
  );
}

function HistorySection({ history }: { history: PersonHistory }) {
  return (
    <PanelSection title="Histórico">
      <ol className="flex flex-col gap-3">
        {history.map((version, index) => (
          <li
            key={`${version.conhecido_desde}|${version.vigente_desde ?? ''}|${index}`}
            className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
          >
            <span className="text-body-md text-ink">
              {[
                version.nome ?? 'Sem nome',
                version.nome_fantasia,
                version.kyc_situacao ? `KYC ${label(KYC_LABELS, version.kyc_situacao)}` : null,
                version.risco ? `risco ${label(RISK_LABELS, version.risco).toLowerCase()}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              {version.conhecido_ate ? <span className="text-ink-mute"> (substituída)</span> : null}
            </span>
            <span className="tnum text-caption text-ink-mute">
              Valeu de {formatDate(version.vigente_desde)} a{' '}
              {version.vigente_ate ? formatDate(version.vigente_ate) : 'hoje'}
            </span>
            <span className="text-caption text-ink-mute">
              Registrado por {version.por ?? 'carga inicial'} em{' '}
              <span className="tnum">{instant(version.conhecido_desde)}</span>
            </span>
          </li>
        ))}
      </ol>
    </PanelSection>
  );
}

function DetailBody({
  person,
  history,
  canEdit,
  onOpenPerson,
  onAddRole,
  onAddDocument,
  onChanged,
}: {
  person: PersonDetail;
  history: PersonHistory | null;
  canEdit: boolean;
  onOpenPerson: (id: string) => void;
  onAddRole: () => void;
  onAddDocument: () => void;
  onChanged: () => void;
}) {
  const pep = person.kyc.pep === null ? 'Não avaliado' : person.kyc.pep ? 'Sim' : 'Não';
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Pill>{label(KIND_LABELS, person.tipo)}</Pill>
          {person.encerrada ? <Pill tone="gold">encerrada</Pill> : null}
          <span className="tnum text-body-md text-ink">{person.documento ?? 'Sem documento'}</span>
        </div>
        {person.documento_mascarado ? (
          <p className="text-caption text-ink-mute">
            CPF mascarado: seu papel não edita o cadastro.
          </p>
        ) : null}
        <PendencyTags labels={person.pendencias.map((code) => label(PENDENCY_LABELS, code))} />
      </div>

      <PanelSection title="Dados">
        <FactList
          items={[
            ['Nome', person.nome],
            ['Nome fantasia ou social', person.nome_fantasia],
            ['E-mail', person.email],
            ['Telefone', person.telefone ? <span className="tnum">{person.telefone}</span> : null],
            ['Observações', person.observacoes],
            [
              'Vigente desde',
              <span key="v" className="tnum">
                {formatDate(person.vigente_desde)}
              </span>,
            ],
          ]}
        />
      </PanelSection>

      <PanelSection title="KYC">
        <FactList
          items={[
            ['Situação', <KycBadge key="s" state={person.kyc.situacao} />],
            [
              'Data',
              <span key="d" className="tnum">
                {formatDate(person.kyc.data)}
              </span>,
            ],
            [
              'Validade',
              <span key="va" className="tnum">
                {formatDate(person.kyc.validade)}
              </span>,
            ],
            ['Risco', person.kyc.risco ? label(RISK_LABELS, person.kyc.risco) : null],
            ['PEP', pep],
          ]}
        />
      </PanelSection>

      <RolesSection
        person={person}
        canEdit={canEdit && !person.encerrada}
        onOpenPerson={onOpenPerson}
        onAdd={onAddRole}
        onChanged={onChanged}
      />

      <PanelSection title="Contatos">
        {person.contatos.length === 0 ? (
          <p className="text-body-md text-ink-mute">
            Ninguém está registrado como contato desta pessoa.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {person.contatos.map((contact) => (
              <li key={contact.id} className="flex flex-col text-body-md text-ink">
                <PersonLink id={contact.id} name={contact.nome} onOpen={onOpenPerson} />
                <span className="tnum text-caption text-ink-mute">
                  {contact.detalhe ? `${contact.detalhe} · ` : ''}desde {formatDate(contact.desde)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>

      <PanelSection title="Documentos">
        {person.documentos.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum documento guardado.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {person.documentos.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} canEdit={canEdit} onChanged={onChanged} />
            ))}
          </ul>
        )}
        {canEdit && !person.encerrada ? (
          <div>
            <Button size="sm" onClick={onAddDocument}>
              Anexar documento
            </Button>
          </div>
        ) : null}
      </PanelSection>

      <RegistrySection person={person} />
      {history ? <HistorySection history={history} /> : null}
    </div>
  );
}

export interface PersonDetailPanelProps {
  id: string | null;
  fallbackTitle?: string;
  /** Editar o cadastro (`editar_cadastro`). */
  canEdit: boolean;
  options: PersonOptions | null;
  onClose: () => void;
  onOpenPerson: (id: string) => void;
  /** O cadastro mudou: a lista recarrega. */
  onChanged: () => void;
}

/** A pessoa aberta sobre a lista: dados, KYC, papéis, contatos, documentos e histórico. */
export function PersonDetailPanel({
  id,
  fallbackTitle,
  canEdit,
  options,
  onClose,
  onOpenPerson,
  onChanged,
}: PersonDetailPanelProps) {
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<'edit' | 'role' | 'document' | null>(null);
  const [ending, setEnding] = useState<{ confirm: boolean; error: string | null }>({
    confirm: false,
    error: null,
  });
  const remote = useRemote(id ? `${id}#${version}` : null, loadDetail);
  const history = useRemote(id ? `${id}#${version}` : null, loadHistory);
  if (!id || !remote) return null;

  const person = remote.status === 'ready' ? remote.data : null;
  const record = history?.status === 'ready' ? history.data : null;
  const reload = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const end = async () => {
    if (!ending.confirm) {
      setEnding({ confirm: true, error: null });
      return;
    }
    try {
      await endPerson(id);
      setEnding({ confirm: false, error: null });
      onChanged();
      onClose();
    } catch (error) {
      setEnding({ confirm: false, error: errorText(error, 'A pessoa não foi encerrada.') });
    }
  };

  return (
    <>
      <SidePanel
        title={person?.nome ?? fallbackTitle ?? 'Pessoa'}
        open
        onClose={onClose}
        footer={
          canEdit && person && !person.encerrada ? (
            <div className="flex w-full flex-col gap-2">
              <ErrorLine message={ending.error} />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant={ending.confirm ? 'destructive' : 'ghost'}
                  onClick={() => void end()}
                >
                  {ending.confirm ? 'Confirmar: encerrar a pessoa' : 'Encerrar pessoa'}
                </Button>
                <Button variant="secondary" onClick={() => setDialog('edit')}>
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
        {person ? (
          <DetailBody
            person={person}
            history={record}
            canEdit={canEdit}
            onOpenPerson={onOpenPerson}
            onAddRole={() => setDialog('role')}
            onAddDocument={() => setDialog('document')}
            onChanged={reload}
          />
        ) : null}
      </SidePanel>
      {dialog === 'edit' && person ? (
        <PersonFormModal
          person={person}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}
      {dialog === 'role' && person ? (
        <RoleDialog
          personId={person.id}
          personName={person.nome}
          options={options}
          today={today()}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}
      {dialog === 'document' && person ? (
        <PersonDocumentModal
          personId={person.id}
          personName={person.nome}
          today={today()}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      ) : null}
    </>
  );
}
