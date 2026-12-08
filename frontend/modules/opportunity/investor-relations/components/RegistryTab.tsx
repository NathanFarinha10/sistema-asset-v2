'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import type { RelationOptions } from '../schemas/relation.schemas';
import { getDashboard, listParties } from '../services/relation.service';
import { EMPTY_FILTERS, filterParties, type PartyFilters } from '../utils/relationView';

import { PartyExport } from './PartyExport';
import { PartyFilterBar } from './PartyFilterBar';
import { PartyTable } from './PartyTable';

const loadParties = () => listParties();
const loadNumbers = () => getDashboard();

type Scope = '' | 'aberto' | 'ganho' | 'perdido';

/**
 * O cadastro central de investidores, distribuidores, prestadores e originadores: a lista com
 * filtros, a busca e a exportação. Cada linha abre a ficha da relação. As contagens vêm do
 * painel (motor); a tela só filtra a lista.
 */
export function RegistryTab({
  options,
  canEdit,
  version,
  openId,
  onOpen,
  onCreate,
}: {
  options: RelationOptions;
  canEdit: boolean;
  version: number;
  openId: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const remote = useRemote(`cadastro#${version}`, loadParties);
  const numbers = useRemote(`cadastro-numeros#${version}`, loadNumbers);
  const [filters, setFilters] = useState<PartyFilters>(EMPTY_FILTERS);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={6} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const n = numbers?.status === 'ready' ? numbers.data : null;
  const rows = filterParties(remote.data, filters);
  return (
    <div className="flex flex-col gap-4">
      {n ? (
        <FiguresBand
          compact
          figures={[
            { label: 'Relações cadastradas', value: formatNumber(n.cadastradas) },
            { label: 'Abertas', value: formatNumber(n.em_prospeccao.quantidade) },
            { label: 'Fechadas', value: formatNumber(n.fechadas) },
            { label: 'Perdidas', value: formatNumber(n.perdidas) },
          ]}
        />
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <FilterChips<Scope>
          label="Situação"
          value={(filters.status as Scope) || ''}
          onChange={(status) => setFilters({ ...filters, status })}
          options={[
            { id: '', label: 'Todas', count: n?.cadastradas },
            { id: 'aberto', label: 'Abertas', count: n?.em_prospeccao.quantidade },
            { id: 'ganho', label: 'Ganhas', count: n?.fechadas },
            { id: 'perdido', label: 'Perdidas', count: n?.perdidas },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <PartyExport rows={rows} name="relacoes-com-investidores" />
          {canEdit ? (
            <Button variant="primary" onClick={onCreate}>
              Nova relação
            </Button>
          ) : null}
        </div>
      </div>
      <PartyFilterBar options={options} filters={filters} onChange={setFilters} withStage />
      <PartyTable
        rows={rows}
        selectedId={openId}
        onOpen={onOpen}
        emptyMessage={
          remote.data.length === 0
            ? 'Nenhuma relação cadastrada ainda.'
            : 'Nenhuma relação com estes filtros.'
        }
      />
    </div>
  );
}
