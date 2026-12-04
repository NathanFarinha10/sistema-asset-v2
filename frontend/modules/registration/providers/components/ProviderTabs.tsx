'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextInput } from '@/shared/components/ui/Field';
import { Pill, type PillTone } from '@/shared/components/ui/Pill';
import { formatDate } from '@/shared/utils/format';
import { formatFileSize, saveBlob } from '@/shared/utils/file';

import type {
  Contact,
  Contract,
  ProviderDetail,
  ProviderDocument,
} from '../schemas/provider.schemas';
import {
  downloadProviderDocument,
  endContact,
  terminateContract,
  withdrawProviderDocument,
} from '../services/provider.service';
import { websiteHref } from '../utils/providerForm';
import {
  CONTRACT_STATE_LABELS,
  DOCUMENT_TYPE_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  VALIDITY_LABELS,
  formatZip,
  label,
} from '../utils/providerLabels';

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

const CONTRACT_TONES: Record<string, PillTone> = {
  a_iniciar: 'tag',
  vigente: 'neutral',
  a_vencer: 'gold',
  vencido: 'overdue',
  rescindido: 'tag',
};

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-body-md text-destructive">
      {message}
    </p>
  );
}

const roleLabel = (role: string) => label(ROLE_LABELS, role);

/** Quantos contratos estão em vigor hoje (vigentes ou a vencer). */
export const liveContracts = (provider: ProviderDetail) =>
  provider.contratos.filter((c) => c.situacao === 'vigente' || c.situacao === 'a_vencer').length;

/* ------------------------------------------- resumo ------------------------------------------- */

export function SummaryTab({ provider }: { provider: ProviderDetail }) {
  const c = provider.cadastro;
  const address = [c.endereco, c.cidade && c.uf ? `${c.cidade}/${c.uf}` : (c.cidade ?? c.uf)]
    .filter(Boolean)
    .join(' · ');
  const zip = formatZip(c.cep);
  const otherNames = provider.prestador.nomes_nos_fundos.filter(
    (name) => name !== provider.prestador.nome
  );
  const tnum = (key: string, value: string | null) =>
    value ? (
      <span key={key} className="tnum">
        {value}
      </span>
    ) : (
      NOT_INFORMED
    );
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Identificação">
        <FactList
          items={[
            ['Nome', provider.prestador.nome],
            ['Razão social', c.razao_social ?? NOT_INFORMED],
            ['Situação', label(STATUS_LABELS, c.situacao)],
            ...(otherNames.length > 0
              ? ([['Também chamado nos fundos de', otherNames.join('; ')]] as [string, ReactNode][])
              : []),
          ]}
        />
      </PanelSection>

      <PanelSection title="Regulatório">
        <FactList
          items={[
            ['Código CVM', tnum('cvm', c.codigo_cvm)],
            ['Código ANBIMA', tnum('anbima', c.codigo_anbima)],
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
            ['Telefone', tnum('tel', c.telefone)],
            ['Endereço', address || NOT_INFORMED],
            ['CEP', tnum('cep', zip)],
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

/* ------------------------------------------- contatos ------------------------------------------ */

function ContactRow({
  contact,
  canEdit,
  onChanged,
}: {
  contact: Contact;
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
      await endContact(contact.id);
      setConfirming(false);
      onChanged();
    } catch (failure) {
      setConfirming(false);
      setError(errorText(failure, 'O contato não foi encerrado.'));
    }
  };
  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={contact.vigente ? 'text-ink' : 'text-ink-mute'}>
          <span className="text-body-md">{contact.nome}</span>
          {contact.cargo ? <Pill className="ml-2">{contact.cargo}</Pill> : null}
        </div>
        {canEdit && contact.vigente ? (
          <Button
            size="sm"
            variant={confirming ? 'destructive' : 'ghost'}
            onClick={() => void close()}
          >
            {confirming ? 'Confirmar: encerrar' : 'Encerrar'}
          </Button>
        ) : null}
      </div>
      {contact.email || contact.telefone ? (
        <span className="tnum text-caption text-ink-secondary">
          {[contact.email, contact.telefone].filter(Boolean).join(' · ')}
        </span>
      ) : null}
      <span className="tnum text-caption text-ink-mute">
        Desde {formatDate(contact.desde)}
        {contact.ate ? ` até ${formatDate(contact.ate)}` : ' · vigente'}
      </span>
      <ErrorLine message={error} />
    </li>
  );
}

export function ContactsTab({
  provider,
  canEdit,
  onAdd,
  onChanged,
}: {
  provider: ProviderDetail;
  canEdit: boolean;
  onAdd: () => void;
  onChanged: () => void;
}) {
  const current = provider.contatos.filter((c) => c.vigente);
  const past = provider.contatos.filter((c) => !c.vigente);
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Contatos vigentes">
        {current.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum contato registrado.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {current.map((contact) => (
              <ContactRow
                key={contact.id}
                contact={contact}
                canEdit={canEdit}
                onChanged={onChanged}
              />
            ))}
          </ul>
        )}
        {canEdit ? (
          <div>
            <Button size="sm" onClick={onAdd}>
              Novo contato
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {past.length > 0 ? (
        <PanelSection title="Encerrados">
          <ul className="flex flex-col gap-3">
            {past.map((contact) => (
              <ContactRow
                key={contact.id}
                contact={contact}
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

/* ------------------------------------------ contratos ------------------------------------------ */

function ContractRow({
  contract,
  canEdit,
  onChanged,
}: {
  contract: Contract;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState<string | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const ended = contract.situacao === 'rescindido';

  const terminate = async () => {
    if ((reason ?? '').trim().length < 5) {
      setState({ busy: false, error: 'Explique o motivo, com ao menos 5 caracteres.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await terminateContract(contract.id, (reason ?? '').trim());
      setState({ busy: false, error: null });
      setReason(null);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'O contrato não foi rescindido.') });
    }
  };

  return (
    <li className="flex flex-col gap-1 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={ended ? 'text-ink-mute' : 'text-ink'}>
          <span className="text-body-md">{contract.referencia}</span>
          <Pill className="ml-2" tone={CONTRACT_TONES[contract.situacao] ?? 'neutral'}>
            {label(CONTRACT_STATE_LABELS, contract.situacao)}
          </Pill>
        </div>
        {canEdit && !ended && reason === null ? (
          <Button size="sm" variant="ghost" onClick={() => setReason('')}>
            Rescindir
          </Button>
        ) : null}
      </div>
      <span className="text-caption text-ink-secondary">
        {roleLabel(contract.funcao)} · {contract.fundo ?? 'Mais de um fundo'}
      </span>
      <span className="tnum text-caption text-ink-mute">
        {formatDate(contract.inicio)}
        {contract.fim ? ` a ${formatDate(contract.fim)}` : ' · prazo indeterminado'}
        {contract.aviso_previo_dias !== null
          ? ` · aviso prévio de ${contract.aviso_previo_dias} dias`
          : ''}
      </span>
      {contract.nivel_de_servico ? (
        <span className="text-caption whitespace-pre-line text-ink-secondary">
          Nível de serviço: {contract.nivel_de_servico}
        </span>
      ) : null}
      {contract.observacoes ? (
        <span className="text-caption whitespace-pre-line text-ink-mute">
          {contract.observacoes}
        </span>
      ) : null}
      {ended ? (
        <span className="text-caption text-ink-mute">
          Rescindido em <span className="tnum">{formatDate(contract.rescindido_em ?? '')}</span>
          {contract.rescindido_por ? ` por ${contract.rescindido_por}` : ''}
          {contract.motivo_rescisao ? `: ${contract.motivo_rescisao}` : ''}
        </span>
      ) : null}
      {reason !== null ? (
        <div className="flex flex-col gap-2 pt-1">
          <Field
            label="Motivo da rescisão"
            hint="O contrato continua no histórico; ele só deixa de valer, a partir de hoje."
          >
            <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={state.busy}
              onClick={() => void terminate()}
            >
              Confirmar rescisão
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

export function ContractsTab({
  provider,
  canEdit,
  onAdd,
  onChanged,
}: {
  provider: ProviderDetail;
  canEdit: boolean;
  onAdd: () => void;
  onChanged: () => void;
}) {
  const open = provider.contratos.filter((c) => c.situacao !== 'rescindido');
  const ended = provider.contratos.filter((c) => c.situacao === 'rescindido');
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Contratos">
        {open.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum contrato registrado.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {open.map((contract) => (
              <ContractRow
                key={contract.id}
                contract={contract}
                canEdit={canEdit}
                onChanged={onChanged}
              />
            ))}
          </ul>
        )}
        {canEdit ? (
          <div>
            <Button size="sm" onClick={onAdd}>
              Novo contrato
            </Button>
          </div>
        ) : null}
      </PanelSection>
      {ended.length > 0 ? (
        <PanelSection title="Rescindidos">
          <ul className="flex flex-col gap-4">
            {ended.map((contract) => (
              <ContractRow
                key={contract.id}
                contract={contract}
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

/* ------------------------------------------- fundos -------------------------------------------- */

export function FundsTab({ provider }: { provider: ProviderDetail }) {
  if (provider.fundos.length === 0) {
    return (
      <p className="text-body-md text-ink-mute">
        Nenhum fundo vigente usa este prestador (o prestador de cada fundo se edita na ficha do
        fundo, pelo CNPJ).
      </p>
    );
  }
  return (
    <DataTable
      caption="Fundos atendidos"
      rows={provider.fundos}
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
        {
          key: 'funcoes',
          header: 'Função',
          render: (row) => row.funcoes.map(roleLabel).join(', '),
        },
      ]}
    />
  );
}

/* ----------------------------------------- documentos ------------------------------------------ */

function DocumentRow({
  doc,
  canEdit,
  onChanged,
}: {
  doc: ProviderDocument;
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
      saveBlob(await downloadProviderDocument(doc.id), doc.arquivo);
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
      await withdrawProviderDocument(doc.id, (reason ?? '').trim());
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

export function DocumentsTab({
  provider,
  canEdit,
  onAdd,
  onChanged,
}: {
  provider: ProviderDetail;
  canEdit: boolean;
  onAdd: () => void;
  onChanged: () => void;
}) {
  const active = provider.documentos.filter((d) => !d.retirado_em);
  const withdrawn = provider.documentos.filter((d) => d.retirado_em);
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
