'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import type { QueueItem } from '../schemas/queue.schemas';
import {
  CHOICE_FILTERS,
  filterTasks,
  parseTaskFilters,
  taskFilterOptions,
  withTaskFilters,
  type ChoiceFilter,
} from '../utils/taskFilters';

/**
 * Os filtros de uma lista de tarefas (Minhas tarefas e Filas por área): os de escolha ficam na URL,
 * a busca é só da tela, e tudo roda sobre os itens que a API já devolveu. `ignored` tira filtros
 * que não fazem sentido na tela (a área, na fila de uma área só): eles nunca restringem e saem da
 * barra.
 */
export function useTaskFilters(items: QueueItem[], ignored: readonly ChoiceFilter[] = []) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [search, setSearch] = useState('');

  const parsed = parseTaskFilters(params, search);
  const filters = ignored.reduce((current, key) => ({ ...current, [key]: '' }), parsed);
  const visible = filterTasks(items, filters);
  const options = taskFilterOptions(items, filters);

  const replaceQuery = (next: URLSearchParams) => {
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const setChoice = (key: ChoiceFilter, value: string) =>
    replaceQuery(withTaskFilters(new URLSearchParams(params.toString()), { [key]: value }));
  const clear = () => {
    setSearch('');
    replaceQuery(
      withTaskFilters(
        new URLSearchParams(params.toString()),
        Object.fromEntries(CHOICE_FILTERS.map((key) => [key, '']))
      )
    );
  };

  return { filters, options, visible, total: items.length, setSearch, setChoice, clear };
}
