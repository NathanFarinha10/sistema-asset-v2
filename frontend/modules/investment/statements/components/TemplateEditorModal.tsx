'use client';

import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import {
  LINE_KINDS,
  STATEMENT_KINDS,
  type LineKind,
  type StatementKind,
  type TemplateDetail,
  type TemplateLine,
} from '../schemas/statements.schemas';
import { getTemplate, updateTemplate } from '../services/statements.service';
import {
  blankTemplateLine,
  LINE_KIND_LABELS,
  moveLine,
  STATEMENT_LABELS,
} from '../utils/statements';

const loadTemplate = (id: string) => getTemplate(id);

interface EditorFormProps {
  template: TemplateDetail;
  sources: { id: string; nome: string }[];
  onClose: () => void;
  onDone: () => void;
}

function EditorForm({ template, sources, onClose, onDone }: EditorFormProps) {
  const [name, setName] = useState(template.nome);
  const [description, setDescription] = useState(template.descricao ?? '');
  const [lines, setLines] = useState<TemplateLine[]>(template.linhas);
  const [kind, setKind] = useState<StatementKind>('dre');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = (index: number, change: Partial<TemplateLine>) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...change } : line)));
  const remove = (index: number) => setLines((current) => current.filter((_, i) => i !== index));
  /** A linha vizinha da mesma demonstração, acima (-1) ou abaixo (+1). */
  const neighbour = (index: number, step: -1 | 1): number => {
    for (let i = index + step; i >= 0 && i < lines.length; i += step) {
      if (lines[i]?.demonstracao === kind) return i;
    }
    return -1;
  };
  const move = (index: number, step: -1 | 1) => {
    const target = neighbour(index, step);
    if (target >= 0) setLines((current) => moveLine(current, index, target));
  };
  const add = () => {
    const last = [...lines].reverse().find((line) => line.demonstracao === kind);
    setLines((current) => [...current, blankTemplateLine(kind, last?.secao ?? '')]);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateTemplate(template.id, {
        nome: name.trim(),
        descricao: description.trim() === '' ? null : description.trim(),
        linhas: lines.map((line) => ({
          ...line,
          secao: line.secao.trim(),
          rotulo: line.rotulo.trim(),
          codigo: line.codigo?.trim() ? line.codigo.trim() : null,
        })),
      });
      onDone();
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'O modelo não foi salvo.');
      setBusy(false);
    }
  };

  const visible = lines.flatMap((line, index) =>
    line.demonstracao === kind ? [{ line, index }] : []
  );

  return (
    <Modal
      open
      title={`Editar o modelo ${template.nome}`}
      subtitle="Salvar abre uma versão nova do modelo. As apurações já feitas guardam as próprias linhas e não mudam."
      className="max-w-5xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={busy || name.trim().length < 3}
            onClick={() => void save()}
          >
            {busy ? 'Salvando…' : 'Salvar modelo'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome do modelo">
            <TextInput value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Descrição (opcional)">
            <TextArea
              rows={1}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        </div>

        <FilterChips<StatementKind>
          label="Demonstração do modelo"
          value={kind}
          onChange={setKind}
          options={STATEMENT_KINDS.map((id) => ({ id, label: STATEMENT_LABELS[id] }))}
        />

        <div className="overflow-x-auto rounded-lg border border-hairline">
          <table className="w-full border-collapse text-body-tabular">
            <caption className="sr-only">Linhas do modelo, na ordem em que aparecem</caption>
            <thead className="bg-canvas-soft">
              <tr>
                {['Seção', 'Linha', 'Tipo', 'Sinal', 'Sugestão automática', ''].map((header) => (
                  <th
                    key={header || 'acoes'}
                    scope="col"
                    className="micro-cap border-b border-hairline px-2 py-2 text-left text-ink-mute"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(({ line, index }) => (
                <tr key={index} className="border-b border-hairline last:border-b-0">
                  <td className="px-2 py-1">
                    <TextInput
                      aria-label="Seção"
                      value={line.secao}
                      onChange={(event) => patch(index, { secao: event.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1">
                    <TextInput
                      aria-label="Nome da linha"
                      value={line.rotulo}
                      onChange={(event) => patch(index, { rotulo: event.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1">
                    <Select
                      aria-label="Tipo da linha"
                      value={line.tipo}
                      onChange={(event) => patch(index, { tipo: event.target.value as LineKind })}
                    >
                      {LINE_KINDS.map((id) => (
                        <option key={id} value={id}>
                          {LINE_KIND_LABELS[id]}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-2 py-1">
                    <Select
                      aria-label="Sinal da linha"
                      value={String(line.sinal)}
                      onChange={(event) => patch(index, { sinal: Number(event.target.value) })}
                    >
                      <option value="1">+ soma</option>
                      <option value="-1">− subtrai</option>
                    </Select>
                  </td>
                  <td className="px-2 py-1">
                    <Select
                      aria-label="Sugestão automática"
                      value={line.fonte_automatica ?? ''}
                      disabled={line.tipo !== 'line'}
                      onChange={(event) =>
                        patch(index, {
                          fonte_automatica: event.target.value === '' ? null : event.target.value,
                        })
                      }
                    >
                      <option value="">Digitada</option>
                      {sources.map((source) => (
                        <option key={source.id} value={source.id}>
                          {source.nome}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-2 py-1">
                    <span className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Subir a linha"
                        disabled={neighbour(index, -1) < 0}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp aria-hidden="true" className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Descer a linha"
                        disabled={neighbour(index, 1) < 0}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown aria-hidden="true" className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Remover a linha"
                        onClick={() => remove(index)}
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </Button>
                    </span>
                  </td>
                </tr>
              ))}
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-ink-mute">
                    Esta demonstração não tem linhas no modelo.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div>
          <Button variant="secondary" onClick={add}>
            Adicionar linha
          </Button>
        </div>
        <p className="text-body-md text-ink-secondary">
          Cada subtotal soma as linhas da própria seção, e o total soma os subtotais. A linha de
          valor leva o sinal: despesa subtrai.
        </p>
        {error ? (
          <p role="alert" className="text-body-md text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export interface TemplateEditorModalProps {
  templateId: string;
  sources: { id: string; nome: string }[];
  onClose: () => void;
  /** O modelo foi salvo (versão nova): a lista recarrega. */
  onDone: () => void;
}

/** O editor das linhas de um modelo de demonstração (criar uma cópia e editá-la). */
export function TemplateEditorModal({
  templateId,
  sources,
  onClose,
  onDone,
}: TemplateEditorModalProps) {
  const remote = useRemote(templateId, loadTemplate);
  if (remote?.status === 'ready') {
    return (
      <EditorForm template={remote.data} sources={sources} onClose={onClose} onDone={onDone} />
    );
  }
  return (
    <Modal open title="Editar o modelo" onClose={onClose} className="max-w-5xl">
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : (
        <LoadingSkeleton variant="table" rows={6} />
      )}
    </Modal>
  );
}
