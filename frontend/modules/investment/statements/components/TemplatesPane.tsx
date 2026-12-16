'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { Assignment, TemplateSummary } from '../schemas/statements.schemas';
import {
  createTemplate,
  endTemplate,
  listTemplates,
  setAssignment,
} from '../services/statements.service';

import { TemplateEditorModal } from './TemplateEditorModal';

/** A chave leva a versão: `<n>`. */
const loadTemplates = () => listTemplates();

function CopyModal({
  source,
  onClose,
  onCreated,
}: {
  source: TemplateSummary;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState(`${source.nome} (cópia)`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = await createTemplate({
        nome: name.trim(),
        descricao: source.descricao,
        copiar_de: source.id,
      });
      onCreated(created.id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'O modelo não foi criado.');
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title="Novo modelo a partir de uma cópia"
      subtitle={`Copia as linhas de ${source.nome}. Depois da cópia, você edita as linhas.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={busy || name.trim().length < 3}
            onClick={() => void create()}
          >
            {busy ? 'Criando…' : 'Criar e editar'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Nome do novo modelo">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        {error ? (
          <p role="alert" className="text-body-md text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export interface TemplatesPaneProps {
  classId: string;
  className: string;
  assignment: Assignment;
  canWrite: boolean;
  /** O modelo da subclasse mudou (a lista de competências e a atribuição recarregam). */
  onAssignmentChanged: () => void;
}

/**
 * Os modelos de DRE, fluxo de caixa e balanço, e o modelo que vale para a subclasse. O modelo-base
 * do sistema não se edita: copia-se e edita-se a cópia. Editar abre uma versão nova, e as
 * apurações já feitas não mudam.
 */
export function TemplatesPane({
  classId,
  className,
  assignment,
  canWrite,
  onAssignmentChanged,
}: TemplatesPaneProps) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${version}`, loadTemplates);
  const [copying, setCopying] = useState<TemplateSummary | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={5} />;
  const catalog = remote.data;
  const reload = () => setVersion((n) => n + 1);

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      reload();
      onAssignmentChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'A operação não foi feita.');
    } finally {
      setBusy(false);
    }
  };

  const selected = chosen || assignment?.modelo_id || '';

  return (
    <section aria-label="Modelos de demonstração" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-hairline bg-canvas-soft p-4">
        <Field label={`Modelo da subclasse ${className}`} className="min-w-64 flex-1">
          <Select
            value={selected}
            disabled={!canWrite || busy}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">Escolha o modelo…</option>
            {catalog.modelos.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </Select>
        </Field>
        {canWrite ? (
          <Button
            variant="secondary"
            disabled={busy || selected === '' || selected === assignment?.modelo_id}
            onClick={() => void act(() => setAssignment(classId, selected))}
          >
            Usar nesta subclasse
          </Button>
        ) : null}
        <p className="text-body-md text-ink-secondary">
          {assignment
            ? `Em uso desde ${formatDate(assignment.desde)}: ${assignment.modelo}.`
            : 'A subclasse ainda não tem modelo.'}
        </p>
      </div>

      {error ? (
        <p role="alert" className="text-body-md text-destructive">
          {error}
        </p>
      ) : null}

      <DataTable<TemplateSummary>
        caption="Modelos de demonstração vigentes"
        rows={catalog.modelos}
        getRowKey={(row) => row.id}
        maxHeight="none"
        columns={[
          {
            key: 'nome',
            header: 'Modelo',
            render: (row) => (
              <span className="flex flex-wrap items-center gap-2">
                {row.nome}
                {row.do_sistema ? <Pill tone="tag">do sistema</Pill> : null}
              </span>
            ),
          },
          { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
          { key: 'versao', header: 'Versão', numeric: true, render: (row) => String(row.versao) },
          { key: 'linhas', header: 'Linhas', numeric: true, render: (row) => String(row.linhas) },
          {
            key: 'classes',
            header: 'Subclasses que usam',
            numeric: true,
            render: (row) => String(row.classes),
          },
          {
            key: 'acoes',
            header: '',
            width: '260px',
            render: (row) =>
              canWrite ? (
                <span className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => setCopying(row)}>
                    Copiar
                  </Button>
                  {row.do_sistema ? null : (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setEditing(row.id)}
                      >
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || row.classes > 0}
                        title={
                          row.classes > 0
                            ? 'Há subclasses usando o modelo: troque o modelo delas antes.'
                            : undefined
                        }
                        onClick={() => void act(() => endTemplate(row.id))}
                      >
                        Encerrar
                      </Button>
                    </>
                  )}
                </span>
              ) : null,
          },
        ]}
      />

      {copying ? (
        <CopyModal
          source={copying}
          onClose={() => setCopying(null)}
          onCreated={(id) => {
            setCopying(null);
            setEditing(id);
            reload();
          }}
        />
      ) : null}
      {editing ? (
        <TemplateEditorModal
          templateId={editing}
          sources={catalog.fontes_automaticas}
          onClose={() => setEditing(null)}
          onDone={() => {
            reload();
            onAssignmentChanged();
          }}
        />
      ) : null}
    </section>
  );
}
