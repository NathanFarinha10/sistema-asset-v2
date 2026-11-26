'use client';

import { useRemote } from '@/shared/lib/useRemote';

import { listDesks } from '../services/queue.service';
import { toggleDesk } from '../utils/deskTags';

const loadDesks = () => listDesks();

const chip = (active: boolean) =>
  `cursor-pointer rounded-full border px-3 py-1 text-caption transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
    active ? 'border-primary text-primary' : 'border-hairline text-ink-secondary'
  }`;

export interface DeskTagPickerProps {
  /** Os slugs das mesas ligadas. */
  value: readonly string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  /** Nome acessível do grupo. */
  label?: string;
}

/**
 * As mesas da organização como botões de liga e desliga: a etiqueta de mesa de uma atividade
 * (a mesa não é fila). As mesas vêm do cadastro da organização, com o nome de hoje.
 */
export function DeskTagPicker({
  value,
  onChange,
  disabled = false,
  label = 'Mesas',
}: DeskTagPickerProps) {
  const remote = useRemote('mesas', loadDesks);

  if (!remote || remote.status === 'loading') {
    return <p className="text-caption text-ink-mute">Carregando as mesas…</p>;
  }
  if (remote.status === 'error') {
    return (
      <p role="alert" className="text-caption text-destructive">
        {remote.message}
      </p>
    );
  }
  if (remote.data.length === 0) {
    return <p className="text-caption text-ink-mute">Nenhuma mesa cadastrada na organização.</p>;
  }

  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
      {remote.data.map((desk) => (
        <button
          key={desk.slug}
          type="button"
          disabled={disabled}
          aria-pressed={value.includes(desk.slug)}
          onClick={() => onChange(toggleDesk(value, desk.slug))}
          className={chip(value.includes(desk.slug))}
        >
          {desk.nome}
        </button>
      ))}
    </div>
  );
}
