'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import type { Registry, RelationOptions } from '../schemas/relation.schemas';
import { getDashboard, listParties } from '../services/relation.service';
import { EMPTY_FILTERS, filterParties, type PartyFilters } from '../utils/relationView';

import { PartyExport } from './PartyExport';
import { PartyFilterBar } from './PartyFilterBar';
import { PartyTable } from './PartyTable';

const loadParties = () => listParties();
const loadNumbers = () => getDashboard();

type Scope = '' | 'ativo' | 'inativo';

const COPY: Record<Registry, { singular: string; create: string; empty: string; file: string }> = {
  parceiros: {
    singular: 'parceiro',
    create: 'Novo parceiro',
    empty: 'Nenhum parceiro cadastrado ainda. Feche uma prospecção ou cadastre um parceiro direto.',
    file: 'cadastro-de-parceiros',
  },
  investidores: {
    singular: 'investidor',
    create: 'Novo investidor',
    empty:
      'Nenhum investidor cadastrado ainda. Feche uma prospecção ou cadastre um investidor direto.',
    file: 'cadastro-de-investidores',
  },
};

/**
 * Um dos dois cadastros, o de Parceiros (distribuidores, prestadores e originadores) ou o de
 * Investidores: quem está na base, se está ativo, e o relacionamento (classificação, responsável
 * e última interação). Entra por prospecção fechada ou por cadastro direto; cada linha
 * abre a ficha. As contagens vêm do painel (motor); a tela só filtra a lista.
 */
export function RegistryTab({
  registry,
  options,
  canEdit,
  version,
  openId,
  onOpen,
  onCreate,
}: {
  registry: Registry;
  options: RelationOptions;
  canEdit: boolean;
  version: number;
  openId: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const remote = useRemote(`cadastro-${registry}#${version}`, loadParties);
  const numbers = useRemote(`cadastro-${registry}-numeros#${version}`, loadNumbers);
  const [filters, setFilters] = useState<PartyFilters>(EMPTY_FILTERS);
  const copy = COPY[registry];
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={6} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const n = numbers?.status === 'ready' ? numbers.data.cadastros[registry] : null;
  const inRegistry = remote.data.filter((p) => p.cadastro === registry);
  const rows = filterParties(inRegistry, filters);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <FilterChips<Scope>
          label="Situação"
          value={(filters.situation as Scope) || ''}
          onChange={(situation) => setFilters({ ...filters, situation })}
          options={[
            { id: '', label: 'Todos', count: n ? n.ativos + n.inativos : undefined },
            { id: 'ativo', label: 'Ativos', count: n?.ativos },
            { id: 'inativo', label: 'Inativos', count: n?.inativos },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          {canEdit ? (
            <Button variant="primary" onClick={onCreate}>
              {copy.create}
            </Button>
          ) : null}
        </div>
      </div>
      <PartyFilterBar
        options={options}
        filters={filters}
        onChange={setFilters}
        withStage={false}
        actions={<PartyExport rows={rows} name={copy.file} />}
        playerTypes={
          registry === 'investidores'
            ? null
            : options.tipos_player.filter((t) => t.id !== 'investidor')
        }
      />
      <PartyTable
        kind={registry}
        rows={rows}
        selectedId={openId}
        onOpen={onOpen}
        emptyMessage={
          inRegistry.length === 0 ? copy.empty : `Nenhum ${copy.singular} com estes filtros.`
        }
      />
    </div>
  );
}
