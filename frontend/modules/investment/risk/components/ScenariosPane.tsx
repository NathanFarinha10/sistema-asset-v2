'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { Option, Scenario } from '../schemas/risk.schemas';
import { getScenarios } from '../services/risk.service';
import { isCurrent, shocksSummary, sortScenarios } from '../utils/risk';

import { EndScenarioModal } from './EndScenarioModal';
import { ScenarioModal } from './ScenarioModal';

const loadScenarios = () => getScenarios();

export interface ScenariosPaneProps {
  categories: Option[];
  canWrite: boolean;
  version: number;
  onChanged: () => void;
}

/** Os cenários de stress: um choque em % do valor por categoria do cadastro. */
export function ScenariosPane({ categories, canWrite, version, onChanged }: ScenariosPaneProps) {
  const remote = useRemote(`scenarios#${version}`, loadScenarios);
  const scenarios = useLastReady(remote);
  const [creating, setCreating] = useState(false);
  const [ending, setEnding] = useState<Scenario | null>(null);

  if (!scenarios && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!scenarios) return <LoadingSkeleton variant="table" rows={4} />;

  const columns: DataTableColumn<Scenario>[] = [
    { key: 'nome', header: 'Nome', render: (row) => row.nome },
    { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
    { key: 'choques', header: 'Choques', render: (row) => shocksSummary(row.choques) },
    { key: 'dono', header: 'Dono', render: (row) => row.dono },
    {
      key: 'vigencia',
      header: 'Vigência',
      numeric: true,
      render: (row) =>
        `${formatDate(row.vigencia_desde)} – ${row.vigencia_ate ? formatDate(row.vigencia_ate) : 'vigente'}`,
    },
    { key: 'por', header: 'Por', render: (row) => row.encerrado_por ?? row.criado_por },
    ...(canWrite
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: Scenario) =>
              isCurrent(row) ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Encerrar o cenário ${row.nome}`}
                  onClick={() => setEnding(row)}
                >
                  Encerrar
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-body-md text-ink-secondary">
        Um cenário é um choque em % do valor por categoria do cadastro: −30 faz a categoria cair
        30%. A categoria sem choque fica parada. Nenhum cenário vem de fábrica: os números são do
        risco. Depois de cadastrar ou encerrar, avalie de novo para o risco usar a mudança.
      </p>

      {canWrite ? (
        <div>
          <Button variant="secondary" onClick={() => setCreating(true)}>
            Novo cenário
          </Button>
        </div>
      ) : null}

      <DataTable<Scenario>
        caption="Cenários de stress cadastrados"
        rows={sortScenarios(scenarios)}
        getRowKey={(row) => row.id}
        maxHeight={480}
        emptyMessage="Nenhum cenário de stress cadastrado."
        columns={columns}
      />

      {creating ? (
        <ScenarioModal
          categories={categories}
          onClose={() => setCreating(false)}
          onDone={onChanged}
        />
      ) : null}
      {ending ? (
        <EndScenarioModal scenario={ending} onClose={() => setEnding(null)} onDone={onChanged} />
      ) : null}
    </div>
  );
}
