'use client';

import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import { useLastReady } from '../hooks/useLastReady';
import { getAssignment, listPeriods } from '../services/statements.service';
import { yearsOf } from '../utils/statements';

import { ConsolidationPane } from './ConsolidationPane';
import { EntryView } from './EntryView';
import { PeriodsPane } from './PeriodsPane';
import { TemplatesPane } from './TemplatesPane';

type Part = 'apuracoes' | 'consolidado' | 'modelos';

const PART_OPTIONS: { id: Part; label: string }[] = [
  { id: 'apuracoes', label: 'Apurações' },
  { id: 'consolidado', label: 'Consolidado' },
  { id: 'modelos', label: 'Modelos' },
];

/** A atribuição pode ser nula (subclasse sem modelo): vai embrulhada para o "último dado pronto". */
const loadAssignment = (key: string) =>
  getAssignment(key.split('#')[0] ?? '').then((current) => ({ current }));
const loadYears = (key: string) =>
  listPeriods(key.split('#')[0] ?? '').then((rows) => yearsOf(rows));

export interface FundStatementsPanelProps {
  /** A subclasse da página; nula quando o fundo não tem subclasse viva. */
  classId: string | null;
  className: string;
  /** Gerir modelos e apurar, fechar e reabrir (`gerir_demonstracoes`). */
  canWrite: boolean;
}

function ClassStatements({
  classId,
  className,
  canWrite,
}: {
  classId: string;
  className: string;
  canWrite: boolean;
}) {
  const [part, setPart] = useState<Part>('apuracoes');
  const [period, setPeriod] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const assignmentRemote = useRemote(`${classId}#${version}`, loadAssignment);
  const yearsRemote = useRemote(`${classId}#${version}`, loadYears);
  const assignment = useLastReady(assignmentRemote);
  const years = useLastReady(yearsRemote);
  const reload = () => setVersion((n) => n + 1);

  if (!assignment && assignmentRemote?.status === 'error') {
    return <ErrorState code={assignmentRemote.code}>{assignmentRemote.message}</ErrorState>;
  }
  if (!assignment) return <LoadingSkeleton variant="table" rows={6} />;

  return (
    <div className="flex flex-col gap-6">
      <FilterChips<Part>
        label="Mostrar"
        value={part}
        onChange={(next) => {
          setPart(next);
          setPeriod(null);
        }}
        options={PART_OPTIONS}
      />
      {part === 'apuracoes' && period === null ? (
        <PeriodsPane
          classId={classId}
          assignment={assignment.current}
          canWrite={canWrite}
          version={version}
          onOpen={setPeriod}
          onGoToTemplates={() => setPart('modelos')}
        />
      ) : null}
      {part === 'apuracoes' && period !== null ? (
        <EntryView
          key={period}
          classId={classId}
          period={period}
          canWrite={canWrite}
          version={version}
          onBack={() => setPeriod(null)}
          onChanged={reload}
        />
      ) : null}
      {part === 'consolidado' ? (
        <ConsolidationPane classId={classId} years={years ?? []} version={version} />
      ) : null}
      {part === 'modelos' ? (
        <TemplatesPane
          classId={classId}
          className={className}
          assignment={assignment.current}
          canWrite={canWrite}
          onAssignmentChanged={reload}
        />
      ) : null}
    </div>
  );
}

/**
 * As demonstrações da subclasse na página do fundo (Fundo › Resultados › Demonstrações): DRE, fluxo de
 * caixa e balanço apurados por competência, o consolidado dos meses fechados e os modelos. A
 * demonstração oficial segue sendo o documento do administrador; esta é a apuração da gestora.
 */
export function FundStatementsPanel({ classId, className, canWrite }: FundStatementsPanelProps) {
  if (!classId) {
    return (
      <EmptyState title="Fundo sem subclasse viva">
        As demonstrações são apuradas por subclasse, e este fundo não tem subclasse em vigor.
      </EmptyState>
    );
  }
  return (
    <ClassStatements key={classId} classId={classId} className={className} canWrite={canWrite} />
  );
}
