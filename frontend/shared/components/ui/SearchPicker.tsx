'use client';

import { useState } from 'react';

import { Button } from './Button';
import { TextInput } from './Field';

export interface PickerOption {
  id: string;
  label: string;
  /** Linha de apoio: código, ISIN, categoria. */
  detail?: string | null;
}

export interface SearchPickerProps<T extends PickerOption> {
  value: T | null;
  onChange: (value: T | null) => void;
  /** Quem busca: o serviço do módulo (o componente não chama a API). */
  search: (term: string) => Promise<T[]>;
  /** Nome acessível do campo de busca. */
  label: string;
  placeholder?: string;
  emptyMessage?: string;
}

/**
 * Busca e escolha de um item (um ativo do cadastro, por exemplo). Promovido do livro de
 * transações quando a esteira precisou do mesmo seletor.
 */
export function SearchPicker<T extends PickerOption>({
  value,
  onChange,
  search,
  label,
  placeholder,
  emptyMessage = 'Nada encontrado com esse termo.',
}: SearchPickerProps<T>) {
  const [term, setTerm] = useState('');
  const [state, setState] = useState<
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'done'; items: T[] }
    | { status: 'error'; message: string }
  >({ status: 'idle' });

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-hairline px-3 py-2">
        <span className="flex flex-col">
          <span className="text-body-md text-ink">{value.label}</span>
          {value.detail ? (
            <span className="tnum text-caption text-ink-mute">{value.detail}</span>
          ) : null}
        </span>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
          Trocar
        </Button>
      </div>
    );
  }

  const run = async () => {
    if (term.trim().length < 2) return;
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', items: await search(term.trim()) });
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Não foi possível buscar.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <TextInput
          aria-label={label}
          placeholder={placeholder}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void run();
            }
          }}
        />
        <Button
          variant="secondary"
          onClick={() => void run()}
          disabled={state.status === 'loading'}
        >
          Buscar
        </Button>
      </div>
      {state.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.message}
        </p>
      ) : null}
      {state.status === 'done' ? (
        state.items.length === 0 ? (
          <p className="text-body-md text-ink-mute">{emptyMessage}</p>
        ) : (
          <ul className="flex max-h-56 flex-col overflow-y-auto rounded-lg border border-hairline">
            {state.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-col px-3 py-2 text-left hover:bg-primary-subdued"
                  onClick={() => onChange(item)}
                >
                  <span className="text-body-md text-ink">{item.label}</span>
                  {item.detail ? (
                    <span className="tnum text-caption text-ink-mute">{item.detail}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
