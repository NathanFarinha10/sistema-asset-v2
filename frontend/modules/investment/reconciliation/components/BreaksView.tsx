'use client';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';

import type { ReconciliationBreak, ReconciliationClass } from '../schemas/reconciliation.schemas';
import { listBreaks } from '../services/reconciliation.service';
import {
  ageLabel,
  buildBreaksQuery,
  classLabel,
  formatByUnit,
  SITUATION_LABELS,
  SITUATIONS,
  type Situation,
} from '../utils/reconciliation';

/** A chave leva a consulta e a versão: `<consulta>#<n>`. */
const loadBreaks = (key: string) => listBreaks(new URLSearchParams(key.split('#')[0]));

const SITUATION_SINGULAR: Record<Situation, string> = {
  aberta: 'aberta',
  justificada: 'justificada',
  resolvida: 'resolvida',
};

export interface BreaksViewProps {
  classes: ReconciliationClass[];
  situation: Situation;
  classId: string;
  selectedId: string;
  version: number;
  go: (change: Record<string, string | null>) => void;
}

function EmptyBreaks({ situation, go }: Pick<BreaksViewProps, 'situation' | 'go'>) {
  if (situation !== 'aberta') {
    return (
      <EmptyState title={`Nenhuma quebra ${SITUATION_SINGULAR[situation]}`}>
        Mude o filtro de situação ou de classe para ver as outras.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      title="Nenhuma quebra aberta"
      action={
        <Button variant="secondary" onClick={() => go({ visao: 'classes', quebra: null })}>
          Ir para as classes
        </Button>
      }
    >
      Hoje o livro só está aberto no DAMA, e a reconciliação roda classe a classe na visão Classes.
      Onde o livro ainda não abriu, não há o que comparar.
    </EmptyState>
  );
}

/** A visão Quebras: o que não bate entre o livro da gestora e a carteira do administrador. */
export function BreaksView({
  classes,
  situation,
  classId,
  selectedId,
  version,
  go,
}: BreaksViewProps) {
  const query = buildBreaksQuery(situation, classId);
  const remote = useRemote(`${query.toString()}#${version}`, loadBreaks);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <FilterChips<Situation>
          label="Situação da quebra"
          value={situation}
          onChange={(next) => go({ situacao: next === 'aberta' ? null : next })}
          options={SITUATIONS.map((id) => ({ id, label: SITUATION_LABELS[id] }))}
        />
        <Field label="Classe" className="w-72">
          <Select value={classId} onChange={(event) => go({ classe: event.target.value || null })}>
            <option value="">Todas as classes</option>
            {classes.map((row) => (
              <option key={row.classe_id} value={row.classe_id}>
                {classLabel(row.fundo, row.classe)}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote?.status === 'ready' ? (
        remote.data.length === 0 ? (
          <EmptyBreaks situation={situation} go={go} />
        ) : (
          <DataTable<ReconciliationBreak>
            caption="Quebras entre o livro e o administrador"
            rows={remote.data}
            getRowKey={(row) => row.id}
            selectedKey={selectedId}
            onRowClick={(row) => go({ quebra: row.id })}
            columns={[
              {
                key: 'classe',
                header: 'Fundo › classe',
                render: (row) => classLabel(row.fundo, row.classe),
              },
              {
                key: 'tipo',
                header: 'Tipo',
                render: (row) => (
                  <span className="flex flex-col">
                    <span>{row.tipo_nome}</span>
                    <span className="text-caption text-ink-mute">{row.rotulo}</span>
                  </span>
                ),
              },
              {
                key: 'livro',
                header: 'Livro',
                numeric: true,
                render: (row) => (
                  <span className="inline-flex items-center gap-2">
                    {formatByUnit(row.livro, row.unidade)}
                    <StatusSeal status="managerial" compact />
                  </span>
                ),
              },
              {
                key: 'administrador',
                header: 'Administrador',
                numeric: true,
                render: (row) => (
                  <span className="inline-flex items-center gap-2">
                    {formatByUnit(row.administrador, row.unidade)}
                    <StatusSeal status="official" compact />
                  </span>
                ),
              },
              {
                key: 'diferenca',
                header: 'Diferença',
                numeric: true,
                render: (row) => (
                  <span className="inline-flex items-center gap-2">
                    {formatByUnit(row.diferenca, row.unidade)}
                    <StatusSeal status="break" compact />
                  </span>
                ),
              },
              {
                key: 'em_reais',
                header: 'Em reais',
                numeric: true,
                render: (row) => formatByUnit(row.em_reais, 'valor'),
              },
              {
                key: 'idade',
                header: 'Idade',
                numeric: true,
                render: (row) => ageLabel(row.desde, row.ocorrencias),
              },
              {
                key: 'causa',
                header: 'Causa',
                render: (row) => row.causa_nome ?? <span className="text-ink-mute">sem causa</span>,
              },
              {
                key: 'pedido',
                header: '',
                render: (row) =>
                  row.pedido_de_justificativa_id ? (
                    <Pill tone="gold">aguardando aprovação</Pill>
                  ) : null,
              },
            ]}
          />
        )
      ) : null}
    </div>
  );
}
