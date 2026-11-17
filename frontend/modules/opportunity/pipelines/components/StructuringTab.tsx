'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatMillions } from '@/shared/utils/format';

import type { Area, PipelineOptions, StructuringDetail } from '../schemas/pipeline.schemas';
import {
  createStructuring,
  getStructuring,
  listStructuring,
  updateActivity,
  updateStructuring,
} from '../services/pipeline.service';
import { parseAmount } from '../utils/pipelineView';

import { DocumentsSection, ParticipantsSection } from './PipelineRecords';

const loadList = (key: string) => listStructuring(key.split('#')[0] as Area);
const loadDetail = (key: string) => getStructuring(key.split('#')[0]);

const FUND_TYPES = ['FIDC', 'FII', 'FIAGRO', 'FIM', 'FIRF', 'FIA', 'FIP', 'Outro'];
const STATUS_LABELS: Record<string, string> = {
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

function ProgressBar({ pct }: { pct: number }) {
  return (
    <span
      className="block h-2 w-full overflow-hidden rounded-full bg-canvas-soft"
      role="img"
      aria-label={`${pct}% concluído`}
    >
      <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
    </span>
  );
}

/**
 * O checklist: uma linha com as fases (feitas/total) e, embaixo, só a fase escolhida, agrupada por
 * etapa. Abre na fase atual; nada fica recolhido (pedido do usuário de 17/11/2026).
 */
type Activity = StructuringDetail['atividades'][number];

/** Responsável e prazo da atividade: com os dois, ela vira tarefa em Atividades. */
function AssignModal({
  activity,
  users,
  onClose,
  onSaved,
}: {
  activity: Activity;
  users: PipelineOptions['usuarios'];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [ownerId, setOwnerId] = useState(activity.responsavel?.id ?? '');
  const [due, setDue] = useState(activity.prazo ?? '');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const save = async () => {
    setState({ busy: true, error: null });
    try {
      await updateActivity(activity.id, { responsavel_id: ownerId || null, prazo: due || null });
      onSaved();
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : 'Não foi salvo.' });
    }
  };
  return (
    <Modal
      title="Responsável e prazo"
      subtitle={activity.titulo}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          Com responsável e prazo, a atividade aparece em Atividades › Minhas Tarefas de quem a
          recebe. Concluir aqui conclui lá.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Responsável">
            <Select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              <option value="">Ninguém</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Prazo">
            <DateInput value={due} onChange={(event) => setDue(event.target.value)} />
          </Field>
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function Checklist({
  detail,
  users,
  canEdit,
  onChanged,
}: {
  detail: StructuringDetail;
  users: PipelineOptions['usuarios'];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<Activity | null>(null);
  const phases = [...new Map(detail.atividades.map((a) => [a.fase_ordem, a.fase])).entries()];
  const current =
    phases.find(([, phase]) => phase === detail.progresso.fase_atual)?.[0] ?? phases[0]?.[0];
  const [selected, setSelected] = useState<number | undefined>(current);
  const editable = canEdit && detail.situacao === 'em_andamento';
  const toggle = async (id: string, done: boolean) => {
    setError(null);
    try {
      await updateActivity(id, { situacao: done ? 'concluida' : 'pendente' });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'A atividade não foi salva.');
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Fases">
        {phases.map(([order, phase]) => {
          const acts = detail.atividades.filter((a) => a.fase_ordem === order);
          const done = acts.filter((a) => a.situacao === 'concluida').length;
          const active = order === selected;
          return (
            <li key={order}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(order)}
                className={`flex h-full w-full flex-col gap-1 rounded-md border p-2 text-left transition-colors ${
                  active ? 'border-primary bg-canvas-soft' : 'border-hairline hover:bg-canvas-soft'
                }`}
              >
                <span className="text-caption text-ink">
                  {order}. {phase}
                </span>
                <span className="tnum text-caption text-ink-mute">
                  {done === acts.length ? 'Concluída' : `${done} de ${acts.length}`}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {phases
        .filter(([order]) => order === selected)
        .map(([order, phase]) => {
          const acts = detail.atividades.filter((a) => a.fase_ordem === order);
          const stages = [...new Map(acts.map((a) => [a.etapa_ordem, a.etapa])).entries()];
          return (
            <section
              key={order}
              aria-label={phase}
              className="rounded-md border border-hairline p-3"
            >
              <div className="flex flex-col gap-3">
                {stages.map(([stageOrder, stage]) => (
                  <fieldset key={stageOrder} className="flex flex-col gap-1">
                    <legend className="mb-1 text-caption text-ink-mute">{stage}</legend>
                    {acts
                      .filter((a) => a.etapa_ordem === stageOrder)
                      .map((a) => (
                        <div key={a.id} className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2 text-body-md text-ink">
                            <input
                              type="checkbox"
                              className="mt-1"
                              checked={a.situacao === 'concluida'}
                              disabled={!editable}
                              onChange={(event) => void toggle(a.id, event.target.checked)}
                            />
                            <span className="flex flex-col">
                              <span
                                className={
                                  a.situacao === 'concluida' ? 'text-ink-mute line-through' : ''
                                }
                              >
                                {a.titulo}
                              </span>
                              {a.concluida_em ? (
                                <span className="text-caption text-ink-mute">
                                  {a.concluida_por ?? 'sistema'} ·{' '}
                                  <span className="tnum">
                                    {formatDate(a.concluida_em.slice(0, 10))}
                                  </span>
                                </span>
                              ) : a.responsavel || a.prazo ? (
                                <span
                                  className={`text-caption ${a.atrasada ? 'text-overdue' : 'text-ink-mute'}`}
                                >
                                  {a.responsavel?.nome ?? 'Sem responsável'}
                                  {a.prazo ? (
                                    <>
                                      {' · até '}
                                      <span className="tnum">{formatDate(a.prazo)}</span>
                                    </>
                                  ) : null}
                                  {a.atrasada ? ' · atrasada' : ''}
                                </span>
                              ) : null}
                            </span>
                          </label>
                          {editable && a.situacao !== 'concluida' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Responsável e prazo de ${a.titulo}`}
                              onClick={() => setAssigning(a)}
                            >
                              {a.responsavel || a.prazo ? 'Trocar' : 'Atribuir'}
                            </Button>
                          ) : null}
                        </div>
                      ))}
                  </fieldset>
                ))}
              </div>
            </section>
          );
        })}
      {assigning ? (
        <AssignModal
          key={assigning.id}
          activity={assigning}
          users={users}
          onClose={() => setAssigning(null)}
          onSaved={() => {
            setAssigning(null);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

function StructuringPanel({
  id,
  options,
  canEdit,
  onClose,
  onChanged,
}: {
  id: string;
  options: PipelineOptions;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const remote = useRemote(`${id}#${version}`, loadDetail);
  const d = remote?.status === 'ready' ? remote.data : null;
  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const patch = async (input: { situacao?: string; fundo_id?: string | null }) => {
    setError(null);
    try {
      await updateStructuring(id, input);
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };
  return (
    <SidePanel
      title={d?.nome ?? 'Fundo em estruturação'}
      open
      onClose={onClose}
      footer={
        canEdit && d ? (
          <div className="flex flex-wrap justify-end gap-2">
            {d.situacao === 'em_andamento' ? (
              <>
                <Button variant="ghost" onClick={() => void patch({ situacao: 'cancelado' })}>
                  Cancelar estruturação
                </Button>
                <Button variant="primary" onClick={() => void patch({ situacao: 'concluido' })}>
                  Concluir
                </Button>
              </>
            ) : (
              <Button onClick={() => void patch({ situacao: 'em_andamento' })}>Reabrir</Button>
            )}
          </div>
        ) : null
      }
    >
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {d ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <span className="flex flex-wrap items-center gap-2">
              <Pill>{d.tipo}</Pill>
              <Pill>{STATUS_LABELS[d.situacao] ?? d.situacao}</Pill>
              {d.montante_alvo !== null ? (
                <span className="tnum text-caption text-ink-mute">
                  Montante-alvo {formatMillions(d.montante_alvo)}
                </span>
              ) : null}
            </span>
            <ProgressBar pct={d.progresso.pct} />
            <span className="tnum text-caption text-ink-mute">
              {d.progresso.concluidas} de {d.progresso.total} atividades · fase atual:{' '}
              {d.progresso.fase_atual ?? '—'}
            </span>
          </div>
          {d.oportunidade ? (
            <p className="text-caption text-ink-mute">
              Veio da oportunidade “{d.oportunidade.titulo}”: os documentos e participantes dela
              aparecem aqui.
            </p>
          ) : null}
          {canEdit ? (
            <div className="flex flex-col gap-2">
              <Field label="Fundo no Cadastro" hint="Ligue quando o fundo existir (CNPJ obtido).">
                <Select
                  value={d.fundo_cadastro?.id ?? ''}
                  onChange={(event) => void patch({ fundo_id: event.target.value || null })}
                >
                  <option value="">Ainda não existe</option>
                  {options.fundos.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              {d.fundo_cadastro ? null : (
                <p className="text-body-md text-ink-secondary">
                  Com o CNPJ em mãos,{' '}
                  <Link
                    href={`/cadastro/fundos?novo_da_estruturacao=${d.id}`}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    cadastre o fundo
                  </Link>
                  : o Novo fundo abre preenchido com o nome, a taxa de gestão e os prestadores, e
                  volta ligado a esta estruturação.
                </p>
              )}
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-body-md text-destructive">
              {error}
            </p>
          ) : null}
          <PanelSection title="Checklist">
            <Checklist detail={d} users={options.usuarios} canEdit={canEdit} onChanged={changed} />
          </PanelSection>
          <PanelSection title="Participantes">
            <ParticipantsSection
              owner={{ kind: 'estruturacao', id: d.id }}
              participants={d.participantes}
              roles={options.papeis}
              canEdit={canEdit && d.situacao === 'em_andamento'}
              onChanged={changed}
            />
          </PanelSection>
          <PanelSection title="Documentos">
            <DocumentsSection
              owner={{ kind: 'estruturacao', id: d.id }}
              documents={d.documentos}
              types={options.tipos_documento}
              canEdit={canEdit}
              onChanged={changed}
              defaultType="regulamento"
            />
          </PanelSection>
        </div>
      ) : null}
    </SidePanel>
  );
}

function NewStructuringModal({
  area,
  options,
  onClose,
  onCreated,
}: {
  area: Area;
  options: PipelineOptions;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('FIDC');
  const [amount, setAmount] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const submit = async () => {
    const value = parseAmount(amount);
    if (name.trim().length < 2) {
      setState({ busy: false, error: 'Dê um nome ao fundo.' });
      return;
    }
    if (amount.trim() && value === null) {
      setState({ busy: false, error: 'Montante-alvo: digite um número.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      onCreated(
        await createStructuring(area, {
          nome: name.trim(),
          tipo: type,
          montante_alvo: value,
          responsavel_id: ownerId || null,
        })
      );
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : 'Não foi criado.' });
    }
  };
  return (
    <Modal
      title="Novo fundo em estruturação"
      subtitle="Nasce com o modelo de 6 fases e 57 atividades do sistema anterior."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome do fundo">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tipo">
            <Select value={type} onChange={(event) => setType(event.target.value)}>
              {FUND_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Montante-alvo (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          <Field label="Responsável" hint="Em branco, você.">
            <Select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
              <option value="">Eu</option>
              {options.usuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** Os fundos em estruturação da área, com o progresso do checklist e a fase atual. */
export function StructuringTab({
  area,
  options,
  canEdit,
  openId,
  onOpen,
}: {
  area: Area;
  options: PipelineOptions;
  canEdit: boolean;
  openId: string | null;
  onOpen: (id: string | null) => void;
}) {
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${area}#${version}`, loadList);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  return (
    <div className="flex flex-col gap-4">
      {canEdit ? (
        <div>
          <Button variant="primary" onClick={() => setCreating(true)}>
            Novo fundo em estruturação
          </Button>
        </div>
      ) : null}
      {remote.data.length === 0 ? (
        <EmptyState title="Nenhum fundo em estruturação">
          Cada fundo novo segue as 6 fases: planejamento, documentos, registro na CVM e CNPJ,
          estrutura operacional, compliance e risco, captação e início.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {remote.data.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => onOpen(f.id)}
                className="flex w-full flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4 text-left shadow-level-1 transition-colors hover:bg-canvas-soft"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="text-heading-sm text-ink-heading">{f.nome}</span>
                  <span className="flex gap-1">
                    <Pill>{f.tipo}</Pill>
                    {f.situacao !== 'em_andamento' ? (
                      <Pill>{STATUS_LABELS[f.situacao] ?? f.situacao}</Pill>
                    ) : null}
                  </span>
                </span>
                <ProgressBar pct={f.progresso.pct} />
                <span className="tnum text-caption text-ink-mute">
                  {f.progresso.pct}% · {f.progresso.fase_atual ?? '—'}
                </span>
                {f.atrasadas > 0 ? (
                  <span className="tnum text-caption text-overdue">
                    {f.atrasadas === 1
                      ? '1 atividade atrasada'
                      : `${f.atrasadas} atividades atrasadas`}
                  </span>
                ) : null}
                <span className="tnum text-caption text-ink-mute">
                  {f.montante_alvo !== null ? `Alvo ${formatMillions(f.montante_alvo)} · ` : ''}
                  {f.responsavel ?? 'sem responsável'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {openId ? (
        <StructuringPanel
          key={openId}
          id={openId}
          options={options}
          canEdit={canEdit}
          onClose={() => onOpen(null)}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
      {creating ? (
        <NewStructuringModal
          area={area}
          options={options}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            onOpen(id);
          }}
        />
      ) : null}
    </div>
  );
}
