'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import type { ClassSummary, Option } from '../schemas/liabilities.schemas';
import { createMovement, getClassDetail } from '../services/liabilities.service';
import {
  buildMovementBody,
  formatQuota,
  initialMovementForm,
  PEOPLE_ROUTE,
  sortClasses,
  suggestedQuota,
  type MovementForm,
} from '../utils/liabilities';

/** A chave (`<classe>#<data>`) leva tudo o que define o recurso. */
const loadClass = (key: string) => {
  const [classId = '', asOf = ''] = key.split('#');
  return getClassDetail(classId, asOf || null);
};

export interface MovementModalProps {
  classes: ClassSummary[];
  kinds: Option[];
  /** A classe aberta na página, se houver; vem pré-selecionada. */
  initialClassId: string;
  asOf: string | null;
  onClose: () => void;
  /** A movimentação foi lançada: a página recarrega. */
  onDone: () => void;
}

/** Lança uma aplicação, um resgate ou um come-cotas de um cotista, com proveniência manual. */
export function MovementModal({
  classes,
  kinds,
  initialClassId,
  asOf,
  onClose,
  onDone,
}: MovementModalProps) {
  const today = todayIso();
  const [form, setForm] = useState<MovementForm>(() => initialMovementForm(initialClassId, today));
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const remote = useRemote(form.classId ? `${form.classId}#${asOf ?? ''}` : null, loadClass);
  const detail = useLastReady(remote);
  const current = detail && detail.classe_id === form.classId ? detail : null;

  const set = <K extends keyof MovementForm>(key: K, value: MovementForm[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const changeClass = (classId: string) =>
    setForm((previous) => ({ ...previous, classId, roleId: '' }));

  const holders = current
    ? [...current.cotistas, ...current.papeis_sem_posicao].flatMap((item) =>
        item.papel_id ? [{ id: item.papel_id, nome: item.nome }] : []
      )
    : [];
  const loadingHolders = form.classId !== '' && !current && remote?.status !== 'error';
  const hiddenNames = current !== null && !current.ve_nomes;
  const quotaHint = suggestedQuota(form.shares, form.value);

  const submit = async () => {
    const built = buildMovementBody(form, today);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createMovement(built.body);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A movimentação não foi lançada.',
      });
    }
  };

  return (
    <Modal
      open
      title="Lançar movimentação"
      subtitle="Passivo"
      className="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Lançando…' : 'Lançar movimentação'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-2 text-caption text-ink-mute">
          <StatusSeal status="manual" /> A movimentação é digitada aqui e fica com o seu nome.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Classe">
            <Select value={form.classId} onChange={(event) => changeClass(event.target.value)}>
              <option value="">Escolha a classe…</option>
              {sortClasses(classes).map((item) => (
                <option key={item.classe_id} value={item.classe_id}>
                  {item.fundo} › {item.classe}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cotista">
            <Select
              value={form.roleId}
              disabled={holders.length === 0}
              onChange={(event) => set('roleId', event.target.value)}
            >
              <option value="">
                {loadingHolders ? 'Carregando os cotistas…' : 'Escolha o cotista…'}
              </option>
              {holders.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {current && hiddenNames ? (
          <p className="text-body-md text-ink-mute">
            Seu papel não permite ver os cotistas desta classe.
          </p>
        ) : null}
        {current && !hiddenNames && holders.length === 0 ? (
          <p className="text-body-md text-ink-mute">
            Esta classe não tem cotista com papel. Cadastre o papel de cotista em{' '}
            <Link
              className="text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              href={PEOPLE_ROUTE}
            >
              Cadastro › Pessoas
            </Link>
            .
          </p>
        ) : null}
        {remote?.status === 'error' && !current ? (
          <p role="alert" className="text-body-md text-destructive">
            {remote.message}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Tipo">
            <Select value={form.kind} onChange={(event) => set('kind', event.target.value)}>
              {kinds.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {kind.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Data de cotização">
            <DateInput
              max={today}
              value={form.quotation}
              onChange={(event) => set('quotation', event.target.value)}
            />
          </Field>
          <Field label="Data de liquidação (opcional)">
            <DateInput
              value={form.settlement}
              onChange={(event) => set('settlement', event.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Cotas">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.shares}
              onChange={(event) => set('shares', event.target.value)}
            />
          </Field>
          <Field label="Valor (R$)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.value}
              onChange={(event) => set('value', event.target.value)}
            />
          </Field>
          <Field
            label="Cota (opcional)"
            hint={
              quotaHint === null
                ? undefined
                : `Sugestão: ${formatQuota(quotaHint)} (valor ÷ cotas); digite para gravar.`
            }
          >
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.quota}
              onChange={(event) => set('quota', event.target.value)}
            />
          </Field>
        </div>

        <Field label="Observação (opcional)">
          <TextArea value={form.note} onChange={(event) => set('note', event.target.value)} />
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
