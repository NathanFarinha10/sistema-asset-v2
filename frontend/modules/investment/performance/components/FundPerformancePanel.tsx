'use client';

import Link from 'next/link';
import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getRanking } from '../services/performance.service';

import { ClassDetail } from './ClassDetail';

const CONTROL_ROUTE = '/operacao/controle/performance';

/** A chave leva a data de referência (vazia = hoje). */
const loadRanking = (key: string) => getRanking(key === '' ? null : key);

export interface FundPerformancePanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`). Nulo = hoje. */
  asOf: string | null;
}

/**
 * A performance das classes de um fundo na página dele (Fundo › Resultados › Performance):
 * a mesma leitura de Operação › Controle › Performance, filtrada pelo fundo. O cadastro de
 * benchmark fica lá.
 */
export function FundPerformancePanel({ fundId, asOf }: FundPerformancePanelProps) {
  const [chosen, setChosen] = useState('');
  const remote = useRemote(asOf ?? '', loadRanking);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  // As classes vivas primeiro; o ranking só traz as que têm série de cotas.
  const classes = remote.data.classes
    .filter((item) => item.fundo_id === fundId)
    .sort((a, b) => Number(a.encerrada) - Number(b.encerrada) || a.classe.localeCompare(b.classe));

  if (classes.length === 0) {
    return (
      <EmptyState
        title="Sem série de cotas"
        action={
          <Link
            href={CONTROL_ROUTE}
            className="text-body-md text-primary underline-offset-2 hover:underline"
          >
            Abrir Operação › Controle › Performance
          </Link>
        }
      >
        Nenhuma classe deste fundo tem carteiras importadas ainda. A performance aparece quando
        houver série de cotas.
      </EmptyState>
    );
  }

  const selected = classes.find((item) => item.classe_id === chosen) ?? classes[0];
  if (!selected) return null;

  return (
    <div className="flex flex-col gap-4">
      {classes.length > 1 ? (
        <FilterChips<string>
          label="Classe"
          value={selected.classe_id}
          onChange={setChosen}
          options={classes.map((item) => ({ id: item.classe_id, label: item.classe }))}
        />
      ) : null}
      <ClassDetail
        key={selected.classe_id}
        classId={selected.classe_id}
        asOf={asOf}
        version={0}
        canEdit={false}
      />
      <p className="text-caption text-ink-mute">
        <Link href={CONTROL_ROUTE} className="text-primary underline-offset-2 hover:underline">
          Ver em Operação › Controle › Performance
        </Link>
      </p>
    </div>
  );
}
