'use client';

import { Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Button } from './Button';
import { Field, TextInput } from './Field';

export interface SearchBoxProps {
  /** Valor inicial (o da URL). Para recomeçar quando a URL muda, troque a `key`. */
  initial: string;
  onSubmit: (value: string) => void;
  label?: string;
  hint?: string;
  placeholder?: string;
}

/** Busca de lista: envia ao apertar Enter ou o botão, para não buscar a cada tecla. */
export function SearchBox({
  initial,
  onSubmit,
  label = 'Buscar',
  hint,
  placeholder,
}: SearchBoxProps) {
  const [value, setValue] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(value);
  };
  return (
    <form onSubmit={submit} role="search" className="flex items-end gap-2">
      <Field label={label} className="w-80" hint={hint}>
        <TextInput
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
        />
      </Field>
      <Button
        type="submit"
        variant="secondary"
        icon={<Search size={16} />}
        className={hint ? 'mb-5' : undefined}
      >
        Buscar
      </Button>
    </form>
  );
}
