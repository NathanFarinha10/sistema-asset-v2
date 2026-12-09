'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select } from '@/shared/components/ui/Field';
import { SearchBox } from '@/shared/components/ui/SearchBox';

import type { RelationOptions } from '../schemas/relation.schemas';
import { EMPTY_FILTERS, hasActiveFilters, type PartyFilters } from '../utils/relationView';

type Named = { id: string; nome: string }[];

function Filter({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Named;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} className="w-44">
      <Select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Todos</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nome}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/**
 * A barra de filtros dos cadastros e da prospecção: a busca e os filtros de Etapa, Instituição,
 * Tipo de player, Área de atuação e Classificação. Os filtros se combinam. `withStage` esconde o
 * filtro de etapa onde o quadro já é por etapa; `playerTypes` restringe os tipos (em Parceiros,
 * sem o investidor) e, nulo, esconde o filtro (em Investidores o tipo é um só).
 */
export function PartyFilterBar({
  options,
  filters,
  onChange,
  withStage,
  playerTypes,
  actions,
}: {
  options: RelationOptions;
  filters: PartyFilters;
  onChange: (next: PartyFilters) => void;
  withStage: boolean;
  playerTypes?: Named | null;
  /** Botões à direita da linha de filtros (a exportação). */
  actions?: ReactNode;
}) {
  // A busca é um formulário que envia no Enter; trocar a chave a esvazia ao limpar os filtros.
  const [resets, setResets] = useState(0);
  const set = (change: Partial<PartyFilters>) => onChange({ ...filters, ...change });
  return (
    <div className="flex flex-wrap items-start gap-3">
      <SearchBox
        key={resets}
        initial={filters.query}
        onSubmit={(query) => set({ query: query.trim() })}
        label="Buscar"
        placeholder="Nome, documento ou responsável"
      />
      {withStage ? (
        <Filter
          label="Etapa"
          value={filters.stage}
          options={options.etapas}
          onChange={(stage) => set({ stage })}
        />
      ) : null}
      <Filter
        label="Instituições"
        value={filters.institution}
        options={options.instituicoes}
        onChange={(institution) => set({ institution })}
      />
      {playerTypes === null ? null : (
        <Filter
          label="Tipo de player"
          value={filters.playerType}
          options={playerTypes ?? options.tipos_player}
          onChange={(playerType) => set({ playerType })}
        />
      )}
      <Filter
        label="Área de atuação"
        value={filters.area}
        options={options.areas}
        onChange={(area) => set({ area })}
      />
      <Filter
        label="Classificação"
        value={filters.classification}
        options={options.classificacoes}
        onChange={(classification) => set({ classification })}
      />
      {hasActiveFilters(filters) ? (
        <div className="flex flex-col gap-1.5">
          <span aria-hidden="true" className="invisible text-body-md font-medium">
            {' '}
          </span>
          <Button
            variant="ghost"
            onClick={() => {
              setResets((n) => n + 1);
              onChange(EMPTY_FILTERS);
            }}
          >
            Limpar filtros
          </Button>
        </div>
      ) : null}
      {actions ? (
        <div className="ml-auto flex flex-col gap-1.5">
          <span aria-hidden="true" className="invisible text-body-md font-medium">
            {' '}
          </span>
          {actions}
        </div>
      ) : null}
    </div>
  );
}
