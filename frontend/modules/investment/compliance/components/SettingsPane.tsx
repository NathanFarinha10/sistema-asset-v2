'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { ComplianceOverview, SettingRow } from '../schemas/compliance.schemas';
import { getSettings } from '../services/compliance.service';

import { SettingModal } from './SettingModal';

const loadSettings = () => getSettings();

export interface SettingsPaneProps {
  overview: ComplianceOverview;
  canWrite: boolean;
  version: number;
  onChanged: () => void;
}

/** Uma linha por fundo: em que base e com que perfil o enquadramento é avaliado. */
export function SettingsPane({ overview, canWrite, version, onChanged }: SettingsPaneProps) {
  const remote = useRemote(`settings#${version}`, loadSettings);
  const rows = useLastReady(remote);
  const [editing, setEditing] = useState<SettingRow | null>(null);

  if (!rows && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!rows) return <LoadingSkeleton variant="table" rows={6} />;

  const baseName = (id: string) => overview.bases.find((item) => item.id === id)?.nome ?? id;
  const profileName = (id: string) => overview.perfis.find((item) => item.id === id)?.nome ?? id;

  const columns: DataTableColumn<SettingRow>[] = [
    { key: 'fundo', header: 'Fundo', render: (row) => row.fundo },
    { key: 'base', header: 'Base', render: (row) => baseName(row.base) },
    {
      key: 'perfil',
      header: 'Perfil',
      render: (row) => (
        <span className="flex flex-col">
          <span>
            {profileName(row.configurado ? row.perfil : (row.perfil_sugerido ?? row.perfil))}
          </span>
          {row.configurado ? null : (
            <span className="text-caption text-ink-mute">sugerido pelo tipo ANBIMA</span>
          )}
        </span>
      ),
    },
    { key: 'nota', header: 'Nota', render: (row) => row.nota },
    {
      key: 'desde',
      header: 'Desde',
      numeric: true,
      render: (row) => formatDate(row.vigencia_desde),
    },
    { key: 'por', header: 'Por', render: (row) => row.por },
    ...(canWrite
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: SettingRow) => (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Configurar o enquadramento de ${row.fundo ?? 'fundo sem nome'}`}
                onClick={() => setEditing(row)}
              >
                Configurar
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-body-md text-ink-secondary">
        Fundo inteiro é a carteira de todas as classes sobre a soma do PL delas, para o fundo em que
        o arquivo de uma classe traz a carteira de todas.
      </p>
      <DataTable<SettingRow>
        caption="Base e perfil do enquadramento por fundo"
        rows={rows}
        getRowKey={(row) => row.fundo_id}
        emptyMessage="Nenhum fundo cadastrado."
        columns={columns}
      />
      {editing ? (
        <SettingModal
          key={editing.fundo_id}
          overview={overview}
          row={editing}
          onClose={() => setEditing(null)}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
