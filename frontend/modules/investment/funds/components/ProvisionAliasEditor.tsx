'use client';

import { Check, Pencil, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { TextInput } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';

const MAX_LENGTH = 60;
const ICON_BUTTON =
  'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50';

/**
 * A identificação de um código de provisão: a etiqueta quando há, e, para quem pode editar, o
 * lápis que abre o campo. Salvar com o campo vazio limpa a identificação. Ela vale para o código
 * dentro do fundo, em todas as datas (pacote taxas-provisoes-extrato, regra 14).
 */
export function ProvisionAliasEditor({
  code,
  alias,
  canEdit,
  onSave,
}: {
  code: string | null;
  alias: string | null;
  canEdit: boolean;
  /** Grava a identificação (texto vazio limpa); rejeita com a mensagem a mostrar. */
  onSave: (code: string, alias: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A provisão sem código não tem a quem dar o nome.
  if (code === null) return <span className="text-ink-mute">—</span>;

  const open = () => {
    setDraft(alias ?? '');
    setError(null);
    setEditing(true);
  };
  const close = () => {
    setEditing(false);
    setError(null);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(code, draft);
      setEditing(false);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Não foi possível salvar a identificação.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={(event) => void submit(event)} className="flex min-w-56 flex-col gap-1">
        <div className="flex items-center gap-1">
          <TextInput
            aria-label={`Identificação do código ${code}`}
            aria-invalid={error ? true : undefined}
            value={draft}
            maxLength={MAX_LENGTH}
            autoFocus
            disabled={saving}
            placeholder="Ex.: Taxa de gestão"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') close();
            }}
            className="h-8 min-h-8 min-w-0 flex-1 py-1"
          />
          <button
            type="submit"
            disabled={saving}
            aria-label={`Salvar a identificação do código ${code}`}
            title="Salvar"
            className={`${ICON_BUTTON} size-7 text-primary hover:bg-primary-subdued`}
          >
            <Check className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={close}
            disabled={saving}
            aria-label="Cancelar"
            title="Cancelar"
            className={`${ICON_BUTTON} size-7 text-ink-mute hover:bg-primary-subdued/60 hover:text-ink`}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        {error ? (
          <span role="alert" className="text-caption text-destructive">
            {error}
          </span>
        ) : null}
      </form>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      {alias ? <Pill tone="tag">{alias}</Pill> : <span className="text-ink-mute">—</span>}
      {canEdit ? (
        <button
          type="button"
          onClick={open}
          aria-label={
            alias ? `Editar a identificação do código ${code}` : `Identificar o código ${code}`
          }
          title={alias ? 'Editar a identificação' : 'Identificar o código'}
          className={`${ICON_BUTTON} size-6 text-ink-mute hover:bg-primary-subdued/60 hover:text-ink`}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}
