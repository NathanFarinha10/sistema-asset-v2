'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatDate } from '@/shared/utils/format';

import type { OpportunityDetail, PipelineOptions } from '../schemas/pipeline.schemas';
import { addApproval, revokeApproval, setChecklistItem } from '../services/pipeline.service';
import { stageProgress } from '../utils/pipelineView';

type Requirement = OpportunityDetail['requisitos'][number];
type Approval = Requirement['aprovacoes'][number];

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/** A aprovação de uma etapa: quem aprova (outra pessoa), a data da decisão e uma nota. */
function ApprovalModal({
  opportunityId,
  stage,
  approval,
  users,
  onClose,
  onSaved,
}: {
  opportunityId: string;
  stage: string;
  approval: Approval;
  users: PipelineOptions['usuarios'];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [approverId, setApproverId] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const save = async () => {
    if (!approverId) return setState({ busy: false, error: 'Escolha quem aprova.' });
    if (!date) return setState({ busy: false, error: 'Informe a data da decisão.' });
    setState({ busy: true, error: null });
    try {
      await addApproval(opportunityId, {
        etapa: stage,
        aprovacao: approval.id,
        approverId,
        date,
        note,
      });
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A aprovação não foi registrada.') });
    }
  };
  return (
    <Modal
      title="Registrar aprovação"
      subtitle={approval.nome}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Registrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          A aprovação é de outra pessoa: quem criou a oportunidade não a aprova.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Quem aprova">
            <Select value={approverId} onChange={(event) => setApproverId(event.target.value)}>
              <option value="">Escolha</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data da decisão">
            <DateInput value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
        </div>
        <Field label="Nota" hint="Opcional; condicionantes, ata ou o que valer registrar.">
          <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** A revogação pede o motivo: a aprovação cai, a etapa volta a pedi-la e o histórico fica. */
function RevokeModal({
  approval,
  onClose,
  onSaved,
}: {
  approval: { id: string; nome: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const save = async () => {
    setState({ busy: true, error: null });
    try {
      await revokeApproval(approval.id, reason);
      onSaved();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A aprovação não foi revogada.') });
    }
  };
  return (
    <Modal
      title="Revogar aprovação"
      subtitle={approval.nome}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Revogar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Motivo" hint="Fica no histórico.">
          <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <>
      <span aria-hidden="true">{ok ? '✓' : '○'}</span>
      <span className="sr-only">{ok ? ' (cumprido)' : ' (falta)'}</span>
    </>
  );
}

/**
 * O que a etapa atual pede (7/12/2026): as informações necessárias, as aprovações de outra pessoa
 * e o checklist de tarefas. Quem bloqueia a saída da etapa fica marcado; o checklist só registra.
 * As etapas anteriores aparecem numa linha cada, com o que ficou pendente.
 */
export function StageRequirements({
  opportunityId,
  requirements,
  currentStage,
  stageNames,
  users,
  canEdit,
  onChanged,
}: {
  opportunityId: string;
  requirements: Requirement[];
  currentStage: string;
  stageNames: { id: string; nome: string }[];
  users: PipelineOptions['usuarios'];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [approving, setApproving] = useState<Approval | null>(null);
  const [revoking, setRevoking] = useState<{ id: string; nome: string } | null>(null);
  const nameOf = (id: string) => stageNames.find((s) => s.id === id)?.nome ?? id;
  const order = stageNames.map((s) => s.id);
  const currentIndex = order.indexOf(currentStage);
  const current = requirements.find((r) => r.etapa === currentStage);
  const earlier = requirements.filter((r) => order.indexOf(r.etapa) < currentIndex);
  const toggle = async (stage: string, item: string, done: boolean) => {
    setError(null);
    try {
      await setChecklistItem(opportunityId, { etapa: stage, item, feito: done });
      onChanged();
    } catch (e) {
      setError(errorText(e, 'O item não foi salvo.'));
    }
  };
  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}
      {current ? (
        <section
          aria-label={`Requisitos de ${nameOf(current.etapa)}`}
          className="flex flex-col gap-4"
        >
          <h4 className="text-heading-sm text-ink-heading">{nameOf(current.etapa)}</h4>
          {current.informacoes.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="micro-cap text-ink-mute">Informações necessárias</span>
              <ul className="flex flex-col gap-1">
                {current.informacoes.map((i) => (
                  <li
                    key={i.id}
                    className={`text-body-md ${i.cumprido ? 'text-ink' : i.bloqueia ? 'text-overdue' : 'text-ink-secondary'}`}
                  >
                    <Mark ok={i.cumprido} /> {i.nome}
                    {!i.cumprido && i.bloqueia ? (
                      <span className="text-caption text-ink-mute">
                        {' '}
                        · bloqueia a saída da etapa
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {current.aprovacoes.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="micro-cap text-ink-mute">Aprovações necessárias</span>
              <ul className="flex flex-col gap-2">
                {current.aprovacoes.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2">
                    <span className="flex flex-col text-body-md">
                      <span className={a.registro ? 'text-ink' : 'text-overdue'}>
                        <Mark ok={Boolean(a.registro)} /> {a.nome}
                      </span>
                      {a.registro ? (
                        <span className="text-caption text-ink-mute">
                          {a.registro.aprovador ?? 'Aprovador'} ·{' '}
                          <span className="tnum">
                            {a.registro.data ? formatDate(a.registro.data) : ''}
                          </span>
                          {a.registro.nota ? ` · ${a.registro.nota}` : ''}
                        </span>
                      ) : (
                        <span className="text-caption text-ink-mute">
                          Bloqueia a saída da etapa.
                        </span>
                      )}
                    </span>
                    {canEdit ? (
                      a.registro ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Revogar a aprovação: ${a.nome}`}
                          onClick={() =>
                            setRevoking({ id: (a.registro as { id: string }).id, nome: a.nome })
                          }
                        >
                          Revogar
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Registrar a aprovação: ${a.nome}`}
                          onClick={() => setApproving(a)}
                        >
                          Registrar
                        </Button>
                      )
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {current.checklist.length > 0 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="micro-cap mb-1 text-ink-mute">Checklist da etapa</legend>
              {current.checklist.map((c) => (
                <label key={c.id} className="flex items-start gap-2 text-body-md text-ink">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={c.feito}
                    disabled={!canEdit}
                    onChange={(event) => void toggle(current.etapa, c.id, event.target.checked)}
                  />
                  <span className="flex flex-col">
                    <span className={c.feito ? 'text-ink-mute line-through' : ''}>{c.nome}</span>
                    {c.feito_em ? (
                      <span className="text-caption text-ink-mute">
                        {c.feito_por ?? 'sistema'} ·{' '}
                        <span className="tnum">{formatDate(c.feito_em.slice(0, 10))}</span>
                      </span>
                    ) : null}
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {current.etapa === 'estruturacao' ? (
            <p className="text-caption text-ink-mute">
              As 6 fases e 57 atividades da estruturação ficam na aba Estruturação.
            </p>
          ) : null}
        </section>
      ) : (
        <p className="text-body-md text-ink-mute">Esta etapa não pede nada mais.</p>
      )}
      {earlier.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label="Etapas anteriores">
          {earlier.map((r) => {
            const progress = stageProgress(r);
            return (
              <li key={r.etapa} className="text-caption text-ink-mute">
                <span className="text-ink-secondary">{nameOf(r.etapa)}</span>
                {' · '}
                {progress.pending === 0
                  ? 'completa'
                  : progress.pending === 1
                    ? '1 pendência'
                    : `${progress.pending} pendências`}
              </li>
            );
          })}
        </ul>
      ) : null}
      {approving ? (
        <ApprovalModal
          key={approving.id}
          opportunityId={opportunityId}
          stage={currentStage}
          approval={approving}
          users={users}
          onClose={() => setApproving(null)}
          onSaved={() => {
            setApproving(null);
            onChanged();
          }}
        />
      ) : null}
      {revoking ? (
        <RevokeModal
          key={revoking.id}
          approval={revoking}
          onClose={() => setRevoking(null)}
          onSaved={() => {
            setRevoking(null);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}
