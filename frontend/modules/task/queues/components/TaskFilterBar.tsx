'use client';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { cn } from '@/shared/utils/cn';
import { formatNumber } from '@/shared/utils/format';

import {
  countActiveFilters,
  type ChoiceFilter,
  type TaskFilterOptions,
  type TaskFilters,
} from '../utils/taskFilters';

/** Os filtros de escolha, na ordem da barra, com o nome do campo e o do "todos". */
const CHOICES: { key: ChoiceFilter; label: string; all: string }[] = [
  { key: 'prioridade', label: 'Prioridade', all: 'Todas' },
  { key: 'situacao', label: 'Situação', all: 'Todas' },
  { key: 'prazo', label: 'Prazo', all: 'Todos' },
  { key: 'origem', label: 'Origem', all: 'Todas' },
  { key: 'fila', label: 'Área', all: 'Todas' },
  { key: 'gestora', label: 'Gestora', all: 'Todas' },
];

/** As colunas do `xl` por quantidade de escolhas; as classes são literais para o Tailwind achá-las. */
const CHOICE_COLUMNS: Record<number, string> = {
  3: 'xl:grid-cols-[minmax(14rem,2fr)_repeat(3,minmax(0,1fr))]',
  4: 'xl:grid-cols-[minmax(14rem,2fr)_repeat(4,minmax(0,1fr))]',
  5: 'xl:grid-cols-[minmax(14rem,2fr)_repeat(5,minmax(0,1fr))]',
  6: 'xl:grid-cols-[minmax(14rem,2fr)_repeat(6,minmax(0,1fr))]',
};

export interface TaskFilterBarProps {
  filters: TaskFilters;
  options: TaskFilterOptions;
  onSearch: (q: string) => void;
  onChoice: (key: ChoiceFilter, value: string) => void;
  onClear: () => void;
  /** Quantas tarefas passam pelos filtros, e quantas há no total. */
  shown: number;
  total: number;
  /** Filtros que não fazem sentido na tela e saem da barra (a área, na fila de uma área só). */
  omit?: readonly ChoiceFilter[];
}

/**
 * A barra de filtros de Minhas tarefas: busca por texto ou código e cinco filtros de escolha
 * (prioridade, situação, prazo, origem e área). Mostra quantas tarefas sobraram e limpa tudo
 * de uma vez.
 */
export function TaskFilterBar({
  filters,
  options,
  onSearch,
  onChoice,
  onClear,
  shown,
  total,
  omit = [],
}: TaskFilterBarProps) {
  const active = countActiveFilters(filters);
  // A gestora só entra na barra quando há o que escolher: quem é de uma gestora só não precisa dela.
  const choices = CHOICES.filter(
    (choice) =>
      !omit.includes(choice.key) &&
      (choice.key !== 'gestora' || options.gestora.length > 1 || filters.gestora !== '')
  );
  return (
    <div className="flex flex-col gap-3" role="search" aria-label="Filtrar tarefas">
      <div
        className={cn(
          'grid grid-cols-2 gap-3 md:grid-cols-4',
          // A busca ocupa o dobro de uma escolha; as classes são literais para o Tailwind achá-las.
          CHOICE_COLUMNS[choices.length] ?? CHOICE_COLUMNS[5]
        )}
      >
        <Field label="Buscar" className="col-span-2 md:col-span-4 xl:col-span-1">
          <TextInput
            type="search"
            placeholder="Título, assunto ou código"
            value={filters.q}
            onChange={(event) => onSearch(event.target.value)}
          />
        </Field>
        {choices.map((choice) => (
          <Field key={choice.key} label={choice.label}>
            <Select
              value={filters[choice.key]}
              onChange={(event) => onChoice(choice.key, event.target.value)}
            >
              <option value="">{choice.all}</option>
              {options[choice.key].map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-ink-mute">
        <p role="status" className="tnum">
          {active === 0
            ? `${formatNumber(total)} ${total === 1 ? 'tarefa' : 'tarefas'}`
            : `Mostrando ${formatNumber(shown)} de ${formatNumber(total)}`}
        </p>
        {active > 0 ? (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Limpar filtros ({formatNumber(active)})
          </Button>
        ) : null}
      </div>
    </div>
  );
}
