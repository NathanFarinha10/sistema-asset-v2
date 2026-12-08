'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { SearchBox } from '@/shared/components/ui/SearchBox';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatMillions } from '@/shared/utils/format';

import type {
  Area,
  PipelineOptions,
  StructuringDetail,
  StructuringItem,
} from '../schemas/pipeline.schemas';
import {
  getStructuring,
  listStructuring,
  updateActivity,
  updateStructuring,
} from '../services/pipeline.service';

import { matchesQuery } from '../utils/pipelineView';

import { DocumentsSection, ParticipantsSection } from './PipelineRecords';

const loadList = (key: string) => listStructuring(key.split('#')[0] as Area);
const loadDetail = (key: string) => getStructuring(key.split('#')[0]);

const STATUS_LABELS: Record<string, string> = {
  em_andamento: 'Em estruturação',
  concluido: 'Concluída',
  cancelado: 'Encerrada',
};

/** Como o fundo saiu da etapa Estruturação (a lista do histórico). */
const OUTCOME_LABELS = {
  concluida: 'Concluída',
  reprovada: 'Reprovada',
  retirada: 'Saiu da etapa',
} as const;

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
  const patch = async (input: { fundo_id: string | null }) => {
    setError(null);
    try {
      await updateStructuring(id, input);
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    }
  };
  return (
    <SidePanel title={d?.nome ?? 'Fundo em estruturação'} open onClose={onClose}>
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
          {canEdit ? (
            <div className="flex flex-col gap-2">
              <Field label="Fundo no Cadastro">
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

type StructuringFund = StructuringItem;

function FundCard({ f, onOpen }: { f: StructuringFund; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4 text-left shadow-level-1 transition-colors hover:bg-canvas-soft"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-heading-sm text-ink-heading">{f.nome}</span>
        <span className="flex gap-1">
          <Pill>{f.tipo}</Pill>
          {f.desfecho ? <Pill>{OUTCOME_LABELS[f.desfecho]}</Pill> : null}
        </span>
      </span>
      <ProgressBar pct={f.progresso.pct} />
      <span className="tnum text-caption text-ink-mute">
        {f.progresso.pct}% · {f.progresso.fase_atual ?? '—'}
      </span>
      {f.atrasadas > 0 ? (
        <span className="tnum text-caption text-overdue">
          {f.atrasadas === 1 ? '1 atividade atrasada' : `${f.atrasadas} atividades atrasadas`}
        </span>
      ) : null}
      <span className="tnum text-caption text-ink-mute">
        {f.montante_alvo !== null ? `Alvo ${formatMillions(f.montante_alvo)} · ` : ''}
        {f.responsavel ?? 'sem responsável'}
        {f.encerrado_em ? ` · encerrado em ${formatDate(f.encerrado_em.slice(0, 10))}` : ''}
      </span>
    </button>
  );
}

/**
 * Os fundos que estão na etapa Estruturação do funil, sozinhos (7/12/2026): não há botão para
 * criar. Os que passaram da etapa, aprovados ou reprovados, ficam no histórico da página.
 */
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
  const [query, setQuery] = useState('');
  const remote = useRemote(`${area}#${version}`, loadList);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const inProgress = remote.data.filter((f) => f.situacao === 'em_andamento');
  const history = remote.data.filter((f) => f.situacao !== 'em_andamento');
  const found = history.filter((f) =>
    matchesQuery(query, [
      f.nome,
      f.tipo,
      f.responsavel,
      f.desfecho ? OUTCOME_LABELS[f.desfecho] : null,
    ])
  );
  return (
    <div className="flex flex-col gap-8">
      {inProgress.length === 0 ? (
        <EmptyState title="Nenhum fundo em estruturação">
          O fundo aparece aqui sozinho quando a oportunidade chega à etapa Estruturação do funil.
          Cada um segue as 6 fases: planejamento, documentos, registro na CVM e CNPJ, estrutura
          operacional, compliance e risco, captação e início.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {inProgress.map((f) => (
            <li key={f.id}>
              <FundCard f={f} onOpen={() => onOpen(f.id)} />
            </li>
          ))}
        </ul>
      )}
      {history.length > 0 ? (
        <section aria-labelledby="structuring-history" className="flex flex-col gap-3">
          <h2 id="structuring-history" className="text-heading-sm text-ink-heading">
            Histórico
          </h2>
          <SearchBox
            initial={query}
            onSubmit={setQuery}
            label="Buscar no histórico"
            placeholder="Nome, tipo ou responsável"
          />
          {found.length === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhum fundo encontrado.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {found.map((f) => (
                <li key={f.id}>
                  <FundCard f={f} onOpen={() => onOpen(f.id)} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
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
    </div>
  );
}
