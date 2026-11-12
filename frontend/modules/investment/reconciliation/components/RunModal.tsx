'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { runFormSchema, type ReconciliationClass } from '../schemas/reconciliation.schemas';
import { runReconciliation } from '../services/reconciliation.service';
import { classLabel, runSummary } from '../utils/reconciliation';

export interface RunModalProps {
  /** Só as classes com livro aberto. */
  classes: ReconciliationClass[];
  initialClassId: string;
  onClose: () => void;
  /** A execução terminou: a visão recarrega. */
  onDone: () => void;
}

/** Roda a reconciliação de uma classe numa data e mostra o resultado. */
export function RunModal({ classes, initialClassId, onClose, onDone }: RunModalProps) {
  const initial = classes.find((row) => row.classe_id === initialClassId);
  const [classId, setClassId] = useState(initial?.classe_id ?? '');
  const [date, setDate] = useState(initial?.ultima_carteira ?? '');
  const [state, setState] = useState<{
    busy: boolean;
    error: string | null;
    result: string | null;
  }>({ busy: false, error: null, result: null });

  const chooseClass = (id: string) => {
    setClassId(id);
    const picked = classes.find((row) => row.classe_id === id);
    if (picked?.ultima_carteira) setDate(picked.ultima_carteira);
    setState({ busy: false, error: null, result: null });
  };

  const submit = async () => {
    const parsed = runFormSchema.safeParse({ classe_id: classId, data: date });
    if (!parsed.success) {
      setState({
        busy: false,
        result: null,
        error: parsed.error.issues[0]?.message ?? 'Confira os campos.',
      });
      return;
    }
    setState({ busy: true, error: null, result: null });
    try {
      const result = await runReconciliation({
        classId: parsed.data.classe_id,
        date: parsed.data.data,
      });
      setState({ busy: false, error: null, result: runSummary(result) });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A reconciliação não rodou.',
      });
    }
  };

  return (
    <Modal
      open
      title="Reconciliar"
      subtitle="Compara o livro da gestora com a carteira do administrador no mesmo dia."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Reconciliando…' : 'Reconciliar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Classe">
          <Select value={classId} onChange={(event) => chooseClass(event.target.value)}>
            <option value="">Escolha a classe…</option>
            {classes.map((row) => (
              <option key={row.classe_id} value={row.classe_id}>
                {classLabel(row.fundo, row.classe)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Data da carteira">
          <DateInput value={date} onChange={(event) => setDate(event.target.value)} />
        </Field>
        {state.error ? (
          <div role="alert" className="flex flex-col gap-1 text-body-md text-destructive">
            <p>{state.error}</p>
            <Link
              href="/operacao/backoffice/lancamentos"
              className="text-primary underline-offset-2 hover:underline"
            >
              Abrir Lançamentos, para calcular a cota
            </Link>
          </div>
        ) : null}
        {state.result ? (
          <p role="status" className="tnum text-body-md text-success">
            {state.result}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
