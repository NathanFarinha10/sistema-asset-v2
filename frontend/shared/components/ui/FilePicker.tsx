'use client';

import { Upload } from 'lucide-react';
import { useId, useState } from 'react';

import { cn } from '@/shared/utils/cn';

import { buttonClasses } from './Button';

export interface FilePickerProps {
  /** O rótulo do campo (acima do botão). */
  label: string;
  /** Texto de apoio (formato, tamanho). */
  hint?: string;
  /** O texto do botão. */
  buttonLabel?: string;
  name?: string;
  accept?: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  onChange?: (files: File[]) => void;
  className?: string;
}

/**
 * O botão de escolher arquivo, com a cara de botão do sistema e o nome do que foi escolhido ao
 * lado. O `<input type="file">` continua sendo o controle de verdade (fica escondido só para o
 * olho): o teclado, o leitor de tela e o `FormData` funcionam como em qualquer formulário.
 */
export function FilePicker({
  label,
  hint,
  buttonLabel = 'Escolher Arquivo',
  name,
  accept,
  multiple = false,
  required = false,
  disabled = false,
  onChange,
  className,
}: FilePickerProps) {
  const [names, setNames] = useState<string[]>([]);
  const labelId = useId();
  const summary =
    names.length === 0
      ? 'Nenhum arquivo escolhido'
      : names.length === 1
        ? names[0]
        : `${names.length} arquivos escolhidos`;
  return (
    <div role="group" aria-labelledby={labelId} className={cn('flex flex-col gap-1.5', className)}>
      <span id={labelId} className="text-body-md font-medium text-ink-secondary">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <label
          className={cn(
            buttonClasses({ variant: 'secondary' }),
            'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary',
            disabled && 'cursor-not-allowed opacity-50'
          )}
        >
          <Upload aria-hidden="true" className="size-4" />
          {buttonLabel}
          <input
            type="file"
            name={name}
            accept={accept}
            multiple={multiple}
            required={required}
            disabled={disabled}
            className="sr-only"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              setNames(files.map((file) => file.name));
              onChange?.(files);
            }}
          />
        </label>
        <span role="status" className="text-body-md text-ink-secondary">
          {summary}
        </span>
      </div>
      {hint ? <span className="text-caption text-ink-mute">{hint}</span> : null}
    </div>
  );
}
