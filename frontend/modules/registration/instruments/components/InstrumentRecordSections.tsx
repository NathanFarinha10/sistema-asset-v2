'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { DESKS } from '@/shared/config/navigation';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { InstrumentDetail, InstrumentRecord } from '../schemas/instrument.schemas';
import {
  addIdentifier,
  decideProposal,
  endIdentifier,
  requestMerge,
  requestSplit,
  searchInstruments,
} from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  MANUAL_IDENTIFIER_KINDS,
  SOURCE_LABELS,
  UNION_REASON_LABELS,
} from '../types/instrument.types';

const label = (labels: Record<string, string>, value: string) => labels[value] ?? value;
const deskLabel = (id: string) => DESKS.find((desk) => desk.id === id)?.label ?? id;
const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

type Busy = { busy: boolean; error: string | null; notice?: string | null };
const IDLE: Busy = { busy: false, error: null, notice: null };
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'A ação falhou.');

/** O aviso de que o pedido foi para o segundo olho, com o caminho. */
function SentForApproval({ children }: { children: string }) {
  return (
    <p role="status" className="text-body-md text-ink-secondary">
      {children} Outra pessoa aprova em{' '}
      <Link
        className="text-primary underline-offset-2 hover:underline"
        href="/atividades/aprovacoes"
      >
        Atividades › Aprovações
      </Link>
      .
    </p>
  );
}

function Feedback({ state }: { state: Busy }) {
  if (state.error) {
    return (
      <p role="alert" className="text-body-md text-destructive">
        {state.error}
      </p>
    );
  }
  return state.notice ? <SentForApproval>{state.notice}</SentForApproval> : null;
}

/** Os identificadores vigentes, com encerrar e acrescentar. */
export function IdentifierEditor({
  instrumentId,
  identifiers,
  canEdit,
  onChanged,
}: {
  instrumentId: string;
  identifiers: InstrumentRecord['identificadores'];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [draft, setDraft] = useState({ tipo: 'isin', valor: '', fonte: 'memoria_de_calculo' });
  const [state, setState] = useState<Busy>(IDLE);
  const run = async (action: () => Promise<void>) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState(IDLE);
      setDraft((current) => ({ ...current, valor: '' }));
      onChanged();
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };
  const hint = MANUAL_IDENTIFIER_KINDS.find((kind) => kind.id === draft.tipo)?.hint;

  return (
    <PanelSection title="Identificadores">
      {identifiers.length === 0 ? (
        <p className="text-body-md text-ink-mute">
          Nenhum identificador: a próxima carteira deste papel não casa sozinha.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {identifiers.map((identifier) => (
            <li
              key={identifier.id}
              className="flex items-center justify-between gap-3 border-l-2 border-hairline pl-3"
            >
              <span className="flex min-w-0 flex-col">
                <span className="tnum break-all text-body-md text-ink">{identifier.valor}</span>
                <span className="text-caption text-ink-mute">
                  {label(IDENTIFIER_KIND_LABELS, identifier.tipo)} ·{' '}
                  {label(SOURCE_LABELS, identifier.fonte)}
                </span>
              </span>
              {canEdit ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={state.busy}
                  onClick={() => void run(() => endIdentifier(instrumentId, identifier.id))}
                >
                  Encerrar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Novo identificador" className="w-40">
            <Select
              value={draft.tipo}
              onChange={(event) => setDraft({ ...draft, tipo: event.target.value })}
            >
              {MANUAL_IDENTIFIER_KINDS.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {IDENTIFIER_KIND_LABELS[kind.id]}
                </option>
              ))}
            </Select>
          </Field>
          {draft.tipo === 'rotulo_fonte' ? (
            <Field label="Fonte do rótulo" className="w-44">
              <Select
                value={draft.fonte}
                onChange={(event) => setDraft({ ...draft, fonte: event.target.value })}
              >
                <option value="memoria_de_calculo">Memória de cálculo</option>
                <option value="xml_anbima">XML ANBIMA</option>
              </Select>
            </Field>
          ) : null}
          <Field label="Valor" className="min-w-0 flex-1" hint={hint ? `Ex.: ${hint}` : undefined}>
            <TextInput
              className="tnum"
              value={draft.valor}
              onChange={(event) => setDraft({ ...draft, valor: event.target.value })}
            />
          </Field>
          <Button
            disabled={state.busy || !draft.valor.trim()}
            onClick={() =>
              void run(() =>
                addIdentifier(instrumentId, {
                  tipo: draft.tipo,
                  valor: draft.valor.trim(),
                  ...(draft.tipo === 'rotulo_fonte' ? { fonte: draft.fonte } : {}),
                })
              )
            }
          >
            Acrescentar
          </Button>
        </div>
      ) : null}
      <Feedback state={state} />
    </PanelSection>
  );
}

/** Onde o instrumento é usado: quantas linhas de cada lugar apontam para ele. */
export function UsageSection({ usage }: { usage: InstrumentRecord['uso'] }) {
  return (
    <PanelSection title="Onde é usado">
      <FactList
        items={[
          ['Linhas de carteira do administrador', formatNumber(usage.linhas_do_administrador)],
          ['Pernas de lançamento do livro', formatNumber(usage.pernas_do_livro)],
          ['Operações da esteira', formatNumber(usage.operacoes)],
          ['Itens de ata do comitê', formatNumber(usage.itens_de_ata)],
        ].map(([term, value]) => [
          term,
          <span key={term} className="tnum">
            {value}
          </span>,
        ])}
      />
    </PanelSection>
  );
}

/** O histórico bitemporal: cada versão, de quando a quando valeu, quem registrou e quando. */
export function HistorySection({ history }: { history: InstrumentRecord['historico'] }) {
  return (
    <PanelSection title="Histórico">
      <ol className="flex flex-col gap-3">
        {history.map((version, index) => (
          <li
            key={`${version.conhecido_desde}|${version.vigente_desde ?? ''}|${index}`}
            className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
          >
            <span className="text-body-md text-ink">
              {version.nome} · {label(CATEGORY_LABELS, version.categoria)} ·{' '}
              {deskLabel(version.mesa)}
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

/** As uniões de que o cadastro participou, com o pedido de separação. */
export function MergesSection({
  merges,
  canEdit,
}: {
  merges: InstrumentRecord['unioes'];
  canEdit: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<Busy>(IDLE);
  if (merges.length === 0) return null;
  const split = async (mergeId: string) => {
    setState({ busy: true, error: null });
    try {
      await requestSplit(mergeId, reason.trim());
      setOpenId(null);
      setReason('');
      setState({ busy: false, error: null, notice: 'O pedido de separação foi aberto.' });
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };
  return (
    <PanelSection title="Uniões">
      <ul className="flex flex-col gap-3">
        {merges.map((merge) => (
          <li key={merge.id} className="flex flex-col gap-2 rounded-md border border-hairline p-3">
            <span className="text-body-md text-ink">
              {merge.papel === 'ficou'
                ? `Recebeu "${merge.origem.nome ?? '—'}"`
                : `Saiu, unido a "${merge.destino.nome ?? '—'}"`}
              {merge.desfeita_em ? <Pill className="ml-2">desfeita</Pill> : null}
            </span>
            <span className="text-caption text-ink-mute">
              {merge.motivo} · pedido por {merge.pedido_por ?? '—'}, aprovado por{' '}
              {merge.aprovado_por ?? '—'} em <span className="tnum">{instant(merge.unido_em)}</span>{' '}
              · <span className="tnum">{formatNumber(merge.referencias_movidas)}</span>{' '}
              referência(s) movida(s)
            </span>
            {merge.desfeita_em ? (
              <span className="text-caption text-ink-mute">
                Separados em <span className="tnum">{instant(merge.desfeita_em)}</span>:{' '}
                {merge.motivo_da_separacao}
              </span>
            ) : canEdit && openId === merge.id ? (
              <div className="flex flex-col gap-2">
                <Field label="Motivo da separação">
                  <TextArea
                    rows={2}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setOpenId(null)}>
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    disabled={state.busy || reason.trim().length < 5}
                    onClick={() => void split(merge.id)}
                  >
                    Pedir separação
                  </Button>
                </div>
              </div>
            ) : canEdit ? (
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setOpenId(merge.id)}>
                  Separar
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <Feedback state={state} />
    </PanelSection>
  );
}

/** As propostas de união do instrumento, com a decisão: unir (com o destino) ou rejeitar. */
export function ProposalsSection({
  instrument,
  canEdit,
  onChanged,
}: {
  instrument: InstrumentDetail;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [state, setState] = useState<Busy>(IDLE);
  if (instrument.propostas_de_uniao.length === 0) return null;

  const decide = async (proposalId: string, decisao: 'unir' | 'rejeitar') => {
    setState({ busy: true, error: null });
    try {
      await decideProposal(proposalId, {
        decisao,
        destino_id: decisao === 'unir' ? target || null : null,
        motivo: reason.trim(),
      });
      setOpenId(null);
      setReason('');
      setState({
        busy: false,
        error: null,
        notice: decisao === 'unir' ? 'O pedido de união foi aberto.' : null,
      });
      onChanged();
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };

  return (
    <PanelSection title="Propostas de união">
      <ul className="flex flex-col gap-3">
        {instrument.propostas_de_uniao.map((proposal) => {
          const deciding = canEdit && proposal.situacao === 'pendente' && openId === proposal.id;
          return (
            <li
              key={proposal.id}
              className="flex flex-col gap-2 rounded-md border border-hairline p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-body-md font-medium text-ink">
                  {label(UNION_REASON_LABELS, proposal.motivo)}
                </span>
                <Pill tone={proposal.situacao === 'pendente' ? 'gold' : 'neutral'}>
                  {proposal.situacao}
                </Pill>
              </div>
              <ul className="flex flex-col gap-1 text-body-md">
                {proposal.instrumentos.map((member) => (
                  <li key={member.id} className="flex items-center gap-2">
                    {deciding ? (
                      <input
                        type="radio"
                        name={`destino-${proposal.id}`}
                        aria-label={`${member.nome} é o cadastro que fica`}
                        checked={target === member.id}
                        onChange={() => setTarget(member.id)}
                      />
                    ) : null}
                    <span
                      className={member.id === instrument.id ? 'font-medium text-ink' : 'text-ink'}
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
              {deciding ? (
                <div className="flex flex-col gap-2">
                  <p className="text-caption text-ink-mute">
                    Marque o cadastro que fica. Os demais que entram na união saem, e tudo passa
                    para ele.
                  </p>
                  <Field label="Motivo">
                    <TextArea
                      rows={2}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </Field>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setOpenId(null)}>
                      Cancelar
                    </Button>
                    <Button
                      size="sm"
                      disabled={state.busy || reason.trim().length < 5}
                      onClick={() => void decide(proposal.id, 'rejeitar')}
                    >
                      Rejeitar: não são o mesmo papel
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={state.busy || reason.trim().length < 5 || !target}
                      onClick={() => void decide(proposal.id, 'unir')}
                    >
                      Pedir união
                    </Button>
                  </div>
                </div>
              ) : canEdit && proposal.situacao === 'pendente' ? (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={() => {
                      setOpenId(proposal.id);
                      setTarget(proposal.destino_id ?? '');
                    }}
                  >
                    Decidir
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <Feedback state={state} />
    </PanelSection>
  );
}

/** Pedir a união deste cadastro a outro, escolhido pela busca. */
export function MergeModal({
  instrument,
  onClose,
}: {
  instrument: InstrumentDetail;
  onClose: () => void;
}) {
  const [target, setTarget] = useState<PickerOption | null>(null);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<Busy>(IDLE);
  const submit = async () => {
    if (!target) return;
    setState({ busy: true, error: null });
    try {
      await requestMerge(instrument.id, target.id, reason.trim());
      setState({ busy: false, error: null, notice: 'O pedido de união foi aberto.' });
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };
  return (
    <Modal
      title="Unir a outro cadastro"
      subtitle={`"${instrument.nome}" sai; os identificadores e as referências passam para o cadastro que fica.`}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {state.notice ? 'Fechar' : 'Cancelar'}
          </Button>
          {state.notice ? null : (
            <Button
              variant="primary"
              disabled={state.busy || !target || reason.trim().length < 5}
              onClick={() => void submit()}
            >
              {state.busy ? 'Pedindo…' : 'Pedir união'}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="O cadastro que fica">
          <SearchPicker
            label="Buscar o cadastro que fica"
            placeholder="Nome, ISIN, código CETIP ou ticker"
            value={target}
            onChange={setTarget}
            search={async (term) =>
              (await searchInstruments(term)).filter((option) => option.id !== instrument.id)
            }
            emptyMessage="Nenhum instrumento com esse termo."
          />
        </Field>
        <Field label="Motivo" hint="Por que os dois cadastros são o mesmo papel.">
          <TextArea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <Feedback state={state} />
      </div>
    </Modal>
  );
}
