'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatMillions } from '@/shared/utils/format';

import type { PartyDetail, RelationOptions } from '../schemas/relation.schemas';
import {
  addContact,
  addInteraction,
  endContact,
  getParty,
  moveParty,
} from '../services/relation.service';
import { PRIORITY_TONES, STATUS_LABEL, STATUS_TONE } from '../utils/relationView';

import { PartyFormModal } from './PartyFormModal';
import { TaskFormModal } from './TaskFormModal';

const loadParty = (key: string) => getParty(key.split('#')[0]);
const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;
const dateTime = (iso: string) => new Date(iso).toLocaleString('pt-BR');

type Busy = { busy: boolean; error: string | null };
const idle: Busy = { busy: false, error: null };

/** Mudar a etapa da prospecção: a perda pede o motivo; o histórico fica. */
function StageSection({
  party,
  options,
  onChanged,
}: {
  party: PartyDetail;
  options: RelationOptions;
  onChanged: () => void;
}) {
  const [stage, setStage] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<Busy>(idle);
  const submit = async () => {
    setState({ busy: true, error: null });
    try {
      await moveParty(party.id, {
        etapa: stage,
        motivo: reason.trim() || undefined,
        nota: note.trim() || undefined,
      });
      setStage('');
      setReason('');
      setNote('');
      setState(idle);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A etapa não mudou.') });
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <Field label="Nova etapa">
        <Select value={stage} onChange={(event) => setStage(event.target.value)}>
          <option value="">Escolha</option>
          {options.etapas
            .filter((e) => e.id !== party.etapa)
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
        </Select>
      </Field>
      {stage === options.perda ? (
        <Field label="Motivo da perda">
          <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      ) : null}
      <Field label="Nota">
        <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!stage || state.busy}
          onClick={() => void submit()}
        >
          Mover
        </Button>
      </div>
    </div>
  );
}

function ContactsSection({
  party,
  canEdit,
  onChanged,
}: {
  party: PartyDetail;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({
    nome: '',
    cargo: '',
    email: '',
    telefone: '',
    principal: false,
  });
  const [state, setState] = useState<Busy>(idle);
  const active = party.contatos.filter((c) => !c.encerrado_em);
  const ended = party.contatos.filter((c) => c.encerrado_em);
  const run = async (action: () => Promise<void>, fallback: string, done?: () => void) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState(idle);
      done?.();
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, fallback) });
    }
  };
  const save = () => {
    if (form.nome.trim().length < 2) {
      setState({ busy: false, error: 'Nome: dê um nome ao contato.' });
      return;
    }
    void run(
      () =>
        addContact(party.id, {
          nome: form.nome.trim(),
          cargo: form.cargo.trim() || null,
          email: form.email.trim() || null,
          telefone: form.telefone.trim() || null,
          principal: form.principal,
        }),
      'O contato não foi salvo.',
      () => {
        setAdding(false);
        setForm({ nome: '', cargo: '', email: '', telefone: '', principal: false });
      }
    );
  };
  return (
    <div className="flex flex-col gap-3">
      {active.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum contato cadastrado.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {active.map((c) => (
            <li
              key={c.id}
              className="flex items-start justify-between gap-3 rounded-md border border-hairline p-3"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-body-md text-ink">
                  {c.nome}
                  {c.principal ? <Pill tone="gold">principal</Pill> : null}
                </span>
                <span className="text-caption text-ink-mute">
                  {[c.cargo, c.email, c.telefone].filter(Boolean).join(' · ') ||
                    'Sem dados de contato'}
                </span>
              </div>
              {canEdit ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={state.busy}
                  onClick={() => void run(() => endContact(c.id), 'O contato não foi encerrado.')}
                >
                  Encerrar
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {ended.length > 0 ? (
        <p className="text-caption text-ink-mute">
          Encerrados: {ended.map((c) => c.nome).join(', ')}
        </p>
      ) : null}
      {canEdit && !adding ? (
        <div>
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Adicionar contato
          </Button>
        </div>
      ) : null}
      {adding ? (
        <div className="flex flex-col gap-3 rounded-md border border-hairline p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome do contato">
              <TextInput
                value={form.nome}
                onChange={(event) => setForm({ ...form, nome: event.target.value })}
              />
            </Field>
            <Field label="Cargo">
              <TextInput
                value={form.cargo}
                onChange={(event) => setForm({ ...form, cargo: event.target.value })}
              />
            </Field>
            <Field label="E-mail">
              <TextInput
                type="email"
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </Field>
            <Field label="Telefone">
              <TextInput
                className="tnum"
                value={form.telefone}
                onChange={(event) => setForm({ ...form, telefone: event.target.value })}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-body-md text-ink">
            <input
              type="checkbox"
              checked={form.principal}
              onChange={(event) => setForm({ ...form, principal: event.target.checked })}
              className="size-4 accent-[var(--color-primary)]"
            />
            Contato principal
          </label>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" disabled={state.busy} onClick={save}>
              Salvar contato
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

function InteractionsSection({
  party,
  options,
  canEdit,
  onChanged,
}: {
  party: PartyDetail;
  options: RelationOptions;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState(options.tipos_interacao[0]?.id ?? 'ligacao');
  const [summary, setSummary] = useState('');
  const [date, setDate] = useState('');
  const [contactId, setContactId] = useState('');
  const [state, setState] = useState<Busy>(idle);
  const save = async () => {
    if (summary.trim().length < 2) {
      setState({ busy: false, error: 'Resumo: escreva o que aconteceu.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addInteraction(party.id, {
        tipo: kind,
        resumo: summary.trim(),
        data: date || undefined,
        contato_id: contactId || null,
      });
      setSummary('');
      setDate('');
      setContactId('');
      setAdding(false);
      setState(idle);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A interação não foi registrada.') });
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {canEdit && !adding ? (
        <div>
          <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>
            Registrar interação
          </Button>
        </div>
      ) : null}
      {adding ? (
        <div className="flex flex-col gap-3 rounded-md border border-hairline p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Tipo">
              <Select value={kind} onChange={(event) => setKind(event.target.value)}>
                {options.tipos_interacao.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Data" hint="Em branco, agora.">
              <DateInput value={date} onChange={(event) => setDate(event.target.value)} />
            </Field>
            <Field label="Contato">
              <Select value={contactId} onChange={(event) => setContactId(event.target.value)}>
                <option value="">—</option>
                {party.contatos
                  .filter((c) => !c.encerrado_em)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
              </Select>
            </Field>
          </div>
          <Field label="O que aconteceu">
            <TextArea
              rows={3}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
            />
          </Field>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" disabled={state.busy} onClick={() => void save()}>
              Registrar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      {party.interacoes.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhuma interação registrada.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {party.interacoes.map((i) => (
            <li key={i.id} className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3">
              <span className="text-body-md text-ink">
                {i.tipo_nome}
                {i.contato?.nome ? ` · ${i.contato.nome}` : ''}
              </span>
              <span className="text-body-md text-ink-secondary">{i.resumo}</span>
              <span className="text-caption text-ink-mute">
                {i.por ?? 'sistema'} · <span className="tnum">{dateTime(i.em)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * A ficha da relação, num painel lateral: dados, etapa, contatos, interações, tarefas, negócios do
 * funil e histórico. A relação aberta fica na URL, para o link de Atividades e o compartilhamento.
 */
export function PartyPanel({
  id,
  options,
  canEdit,
  onClose,
  onChanged,
  onOpenDeals,
}: {
  id: string;
  options: RelationOptions;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
  onOpenDeals: () => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}#${version}`, loadParty);
  const [editing, setEditing] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const party = remote?.status === 'ready' ? remote.data : null;
  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  return (
    <SidePanel title={party?.nome ?? 'Relação'} open onClose={onClose}>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {party ? (
        <div className="flex flex-col gap-8">
          <PanelSection title="Dados">
            <div className="flex flex-col gap-3">
              <FactList
                items={[
                  [
                    'Situação',
                    <span key="s" className="flex flex-wrap items-center gap-2">
                      <Pill tone={STATUS_TONE[party.status]}>{STATUS_LABEL[party.status]}</Pill>
                      <span>{party.etapa_nome}</span>
                    </span>,
                  ],
                  ['Tipo de player', party.tipo_player_nome],
                  [
                    'Instituições',
                    party.instituicoes.length > 0
                      ? party.instituicoes.map((i) => i.nome).join(', ')
                      : null,
                  ],
                  [
                    'Áreas de atuação',
                    party.areas.length > 0 ? party.areas.map((a) => a.nome).join(', ') : null,
                  ],
                  ['Classificação', party.classificacao_nome],
                  [
                    'Documento',
                    party.documento ? <span className="tnum">{party.documento}</span> : null,
                  ],
                  [
                    'Ticket estimado',
                    party.ticket_estimado === null ? null : (
                      <span key="t" className="tnum">
                        {formatCurrency(party.ticket_estimado)}
                      </span>
                    ),
                  ],
                  ['Responsável', party.responsavel?.nome ?? null],
                  ['Como chegou', party.origem],
                  ['Site', party.site],
                  ['Cidade', party.cidade],
                  ['Pessoa do Cadastro', party.pessoa?.nome ?? null],
                  ['Motivo da perda', party.motivo_perda],
                  ['Observações', party.observacoes],
                ]}
              />
              {canEdit ? (
                <div>
                  <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                    Editar dados
                  </Button>
                </div>
              ) : null}
            </div>
          </PanelSection>

          {canEdit ? (
            <PanelSection title="Mudar de etapa">
              <StageSection party={party} options={options} onChanged={changed} />
            </PanelSection>
          ) : null}

          <PanelSection title="Contatos">
            <ContactsSection party={party} canEdit={canEdit} onChanged={changed} />
          </PanelSection>

          <PanelSection title="Interações">
            <InteractionsSection
              party={party}
              options={options}
              canEdit={canEdit}
              onChanged={changed}
            />
          </PanelSection>

          <PanelSection title="Tarefas">
            <div className="flex flex-col gap-3">
              {party.tarefas.length === 0 ? (
                <p className="text-body-md text-ink-mute">Nenhuma tarefa.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {party.tarefas.map((t) => (
                    <li
                      key={t.id}
                      className="flex flex-col gap-1 rounded-md border border-hairline p-3"
                    >
                      <span className="text-body-md text-ink">{t.titulo}</span>
                      <span className="flex flex-wrap items-center gap-2 text-caption text-ink-mute">
                        <Pill tone="tag">{t.coluna_nome}</Pill>
                        <Pill tone={PRIORITY_TONES[t.prioridade] ?? 'neutral'}>{t.prioridade}</Pill>
                        {t.prazo ? (
                          <span className="tnum">
                            {t.atrasada ? 'Atrasada · ' : ''}
                            {formatDate(t.prazo)}
                          </span>
                        ) : null}
                        <span>{t.responsavel.nome}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {canEdit ? (
                <div>
                  <Button size="sm" variant="secondary" onClick={() => setTaskOpen(true)}>
                    Nova tarefa
                  </Button>
                </div>
              ) : null}
            </div>
          </PanelSection>

          <PanelSection title="Negócios">
            {party.negocios.length === 0 ? (
              <p className="text-body-md text-ink-mute">
                Nenhum negócio no funil. Crie um na aba Negócios, escolhendo esta relação.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {party.negocios.map((n) => (
                  <li key={n.id} className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={onOpenDeals}
                      className="w-fit text-left text-body-md text-primary underline-offset-2 hover:underline"
                    >
                      {n.titulo}
                    </button>
                    <span className="tnum text-caption text-ink-mute">
                      {[
                        n.etapa,
                        n.valor_esperado === null ? null : formatMillions(n.valor_esperado),
                        n.previsao_fechamento ? formatDate(n.previsao_fechamento) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>

          <PanelSection title="Histórico">
            <ol className="flex flex-col gap-3">
              {party.historico.map((e, index) => (
                <li
                  key={`${e.em}|${index}`}
                  className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
                >
                  <span className="text-body-md text-ink">
                    {e.de_nome ? `${e.de_nome} → ${e.para_nome}` : `Cadastrada em ${e.para_nome}`}
                  </span>
                  <span className="text-caption text-ink-mute">
                    {e.por ?? 'sistema'} · <span className="tnum">{dateTime(e.em)}</span>
                    {e.nota ? ` · ${e.nota}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </PanelSection>
        </div>
      ) : null}
      {editing && party ? (
        <PartyFormModal
          options={options}
          party={party}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            changed();
          }}
        />
      ) : null}
      {taskOpen && party ? (
        <TaskFormModal
          options={options}
          party={{ id: party.id, nome: party.nome }}
          onClose={() => setTaskOpen(false)}
          onSaved={() => {
            setTaskOpen(false);
            changed();
          }}
        />
      ) : null}
    </SidePanel>
  );
}
