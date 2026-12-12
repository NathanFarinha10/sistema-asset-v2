'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker } from '@/shared/components/ui/SearchPicker';
import { useRemote } from '@/shared/lib/useRemote';

import type { EquityBook } from '../schemas/equity.schemas';
import { createBook, listEquityProjects, updateBook } from '../services/equity.service';
import { emptyAllocation, toBookPayload, type AllocationDraft } from '../utils/equityView';

const loadProjects = () => listEquityProjects();
/* ------------------------------------------- o editor do book ------------------------------------------- */

export function BookEditor({
  book,
  onClose,
  onSaved,
}: {
  book: EquityBook | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const projects = useRemote('projects', loadProjects);
  const [name, setName] = useState(book?.nome ?? '');
  const [notes, setNotes] = useState(book?.observacoes ?? '');
  const [rows, setRows] = useState<AllocationDraft[]>(() =>
    book && book.alocacoes.length > 0
      ? book.alocacoes.map((a) => ({
          project: { id: a.empreendimento_id, label: a.nome, detail: null },
          stake: String(a.fatia).replace('.', ','),
        }))
      : [emptyAllocation()]
  );
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const options = projects?.status === 'ready' ? projects.data : [];
  const search = async (term: string) => {
    const wanted = term.trim().toLowerCase();
    return options
      .filter((p) => p.nome.toLowerCase().includes(wanted))
      .map((p) => ({ id: p.id, label: p.nome, detail: null }));
  };
  const change = (index: number, patch: Partial<AllocationDraft>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const submit = async () => {
    const checked = toBookPayload(name, notes, rows);
    if (!checked.ok) {
      setState({ busy: false, error: checked.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      if (book) {
        await updateBook(book.id, checked.payload);
        onSaved(book.id);
      } else {
        onSaved(await createBook(checked.payload));
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O book não foi salvo.',
      });
    }
  };

  return (
    <Modal
      open
      title={book ? 'Editar book' : 'Novo book'}
      subtitle="Um book é um cenário de alocação sobre os fluxos dos empreendimentos, uma fatia de cada. Não é posição: não tem valor, caixa nem aporte. A lista abaixo substitui a que valia; a anterior fica no histórico."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome do book">
            <TextInput value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Observações" className="sm:col-span-2">
            <TextArea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>

        <div className="flex flex-col gap-3">
          {rows.map((row, index) => (
            <fieldset
              key={index}
              className="grid grid-cols-1 items-end gap-3 rounded-lg border border-hairline p-3 sm:grid-cols-[1fr_8rem_auto]"
            >
              <legend className="px-1 text-caption text-ink-mute">
                Empreendimento {index + 1}
              </legend>
              <div className="flex flex-col gap-1.5">
                <span className="text-body-md font-medium text-ink-secondary">Empreendimento</span>
                <SearchPicker
                  label="Buscar o empreendimento"
                  placeholder="Nome do empreendimento"
                  value={row.project}
                  search={search}
                  emptyMessage="Nenhum empreendimento com fluxo importado com esse nome."
                  onChange={(project) => change(index, { project })}
                />
              </div>
              <Field label="Fatia (%)">
                <TextInput
                  className="tnum"
                  inputMode="decimal"
                  value={row.stake}
                  onChange={(e) => change(index, { stake: e.target.value })}
                />
              </Field>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Tirar o empreendimento ${index + 1}`}
                onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
              >
                Tirar
              </Button>
            </fieldset>
          ))}
          <div>
            <Button size="sm" onClick={() => setRows((current) => [...current, emptyAllocation()])}>
              Acrescentar empreendimento
            </Button>
          </div>
        </div>
        <p className="text-caption text-ink-mute">
          A fatia vai de 0 (exclusivo) a 100% e multiplica o fluxo de cada mês. O empreendimento
          precisa ter fluxo importado.
        </p>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
