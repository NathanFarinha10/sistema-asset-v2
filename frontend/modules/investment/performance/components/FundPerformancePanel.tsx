'use client';

import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { getRanking } from '../services/performance.service';

import { BenchmarkModal } from './BenchmarkModal';
import { ClassDetail } from './ClassDetail';

/** A chave leva a data de referência (vazia = hoje). */
const loadRanking = (key: string) => getRanking(key === '' ? null : key);

export interface FundPerformancePanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`). Nulo = hoje. */
  asOf: string | null;
  /** Cadastrar benchmark. */
  canEdit: boolean;
}

/**
 * A performance das subclasses de um fundo na página dele (Fundo › Resultados › Performance):
 * o desempenho de cada subclasse contra o benchmark, com o cadastro de um novo benchmark.
 */
export function FundPerformancePanel({ fundId, asOf, canEdit }: FundPerformancePanelProps) {
  const [chosen, setChosen] = useState('');
  const [version, setVersion] = useState(0);
  const [modalClass, setModalClass] = useState<string | null>(null);
  const remote = useRemote(asOf ?? '', loadRanking);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  // As subclasses vivas primeiro; o ranking só traz as que têm série de cotas.
  const classes = remote.data.classes
    .filter((item) => item.fundo_id === fundId)
    .sort((a, b) => Number(a.encerrada) - Number(b.encerrada) || a.classe.localeCompare(b.classe));

  if (classes.length === 0) {
    return (
      <EmptyState title="Sem série de cotas">
        Nenhuma subclasse deste fundo tem carteiras importadas ainda. A performance aparece quando
        houver série de cotas.
      </EmptyState>
    );
  }

  const selected = classes.find((item) => item.classe_id === chosen) ?? classes[0];
  if (!selected) return null;
  const reload = () => setVersion((v) => v + 1);

  return (
    <div className="flex flex-col gap-4">
      {classes.length > 1 ? (
        <FilterChips<string>
          label="Subclasse"
          value={selected.classe_id}
          onChange={setChosen}
          options={classes.map((item) => ({ id: item.classe_id, label: item.classe }))}
        />
      ) : null}
      <ClassDetail
        key={selected.classe_id}
        classId={selected.classe_id}
        asOf={asOf}
        version={version}
        canEdit={canEdit}
        onRegister={setModalClass}
      />
      {canEdit && modalClass !== null ? (
        <BenchmarkModal classId={modalClass} onClose={() => setModalClass(null)} onDone={reload} />
      ) : null}
    </div>
  );
}
