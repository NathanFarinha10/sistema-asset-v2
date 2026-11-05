'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, TextInput } from '@/shared/components/ui/Field';

import type { CatalogOption, JobTitle } from '../schemas/org.schemas';
import { createJobTitle, updateJobTitle } from '../services/org.service';

/** Os cargos da casa: criar, desativar e reativar (o cargo não se apaga). */
export function JobTitles({
  titles,
  areaKinds,
  canEdit,
  onChanged,
}: {
  titles: JobTitle[];
  areaKinds: CatalogOption[];
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [name, setName] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const run = async (work: () => Promise<unknown>) => {
    setState({ busy: true, error: null });
    try {
      await work();
      setState({ busy: false, error: null });
      onChanged();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A alteração falhou.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption="Cargos"
        rows={titles}
        getRowKey={(row) => row.id}
        density="dense"
        columns={[
          {
            key: 'nome',
            header: 'Cargo',
            render: (row) =>
              row.ativo ? row.nome : <span className="text-ink-mute">{row.nome} (inativo)</span>,
          },
          {
            key: 'area',
            header: 'Área típica',
            render: (row) => areaKinds.find((a) => a.id === row.tipo_area)?.label ?? '—',
          },
          ...(canEdit
            ? [
                {
                  key: 'acao',
                  header: 'Situação',
                  render: (row: JobTitle) => (
                    <Button
                      variant="secondary"
                      disabled={state.busy}
                      aria-label={`${row.ativo ? 'Desativar' : 'Reativar'} o cargo ${row.nome}`}
                      onClick={() => void run(() => updateJobTitle(row.id, { ativo: !row.ativo }))}
                    >
                      {row.ativo ? 'Desativar' : 'Reativar'}
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
      {canEdit ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Novo cargo" className="min-w-64 flex-1">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Button
            variant="secondary"
            disabled={state.busy || !name.trim()}
            onClick={() =>
              void run(async () => {
                await createJobTitle({ nome: name.trim() });
                setName('');
              })
            }
          >
            Criar cargo
          </Button>
        </div>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
