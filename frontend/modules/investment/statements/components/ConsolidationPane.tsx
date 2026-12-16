'use client';

import { useState } from 'react';

import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';

import type {
  ConsolidatedPeriod,
  Granularity,
  StatementKind,
  StatementLine,
} from '../schemas/statements.schemas';
import { getConsolidation } from '../services/statements.service';
import { formatAmount, GRANULARITY_OPTIONS, STATEMENT_LABELS } from '../utils/statements';

import { BalanceNote } from './EntryView';

/** A chave leva a subclasse, a granularidade, o ano e a versão: `<subclasse>|<g>|<ano>#<n>`. */
const loadConsolidation = (key: string) => {
  const [classId = '', granularity = 'trimestral', rest = ''] = key.split('|');
  return getConsolidation(classId, granularity as Granularity, Number(rest.split('#')[0]));
};

interface Row {
  key: string;
  secao: string;
  rotulo: string;
  tipo: StatementLine['tipo'];
  /** O resultado de cada período, pela chave do período. */
  values: Map<string, number>;
}

/**
 * Junta as linhas dos períodos pelo nome, na ordem em que aparecem. É só alinhamento de colunas:
 * os valores já vêm somados pelo motor.
 */
function alignRows(periods: ConsolidatedPeriod[], kind: StatementKind): Row[] {
  const rows = new Map<string, Row>();
  for (const period of periods) {
    const statement = period.demonstracoes.find((s) => s.demonstracao === kind);
    for (const line of statement?.linhas ?? []) {
      const key = `${line.secao}|${line.tipo}|${line.rotulo}`;
      const row = rows.get(key) ?? {
        key,
        secao: line.secao,
        rotulo: line.rotulo,
        tipo: line.tipo,
        values: new Map<string, number>(),
      };
      row.values.set(period.periodo, line.valor);
      rows.set(key, row);
    }
  }
  return [...rows.values()];
}

export interface ConsolidationPaneProps {
  classId: string;
  /** Os anos com competência, do mais novo para o mais antigo. */
  years: number[];
  version: number;
}

/**
 * As apurações **fechadas** consolidadas por mês, trimestre, semestre ou ano: DRE e fluxo somam os
 * meses, e o balanço vale o do último mês. O período diz quantos meses fechados o compõem.
 */
export function ConsolidationPane({ classId, years, version }: ConsolidationPaneProps) {
  const [granularity, setGranularity] = useState<Granularity>('trimestral');
  const [year, setYear] = useState<number>(years[0] ?? new Date().getFullYear());
  const [kind, setKind] = useState<StatementKind>('dre');
  const remote = useRemote(`${classId}|${granularity}|${year}#${version}`, loadConsolidation);

  const yearOptions = years.includes(year) ? years : [year, ...years];
  const periods = remote?.status === 'ready' ? remote.data.periodos : [];
  const rows = alignRows(periods, kind);
  const columns: DataTableColumn<Row>[] = [
    { key: 'secao', header: 'Seção', width: '180px', render: (row) => row.secao },
    {
      key: 'rotulo',
      header: 'Linha',
      render: (row) => (
        <span className={cn(row.tipo === 'subtotal' || row.tipo === 'total' ? 'font-medium' : '')}>
          {row.rotulo}
        </span>
      ),
    },
    ...periods.map((period): DataTableColumn<Row> => ({
      key: period.periodo,
      header: period.rotulo,
      numeric: true,
      width: '150px',
      render: (row) => {
        const value = row.values.get(period.periodo);
        return value === undefined || row.tipo === 'header' ? null : formatAmount(value);
      },
    })),
  ];
  const incomplete = periods.filter((period) => !period.completo);
  const lastBalance = periods[periods.length - 1]?.balanco ?? null;

  return (
    <section aria-label="Demonstrações consolidadas" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FilterChips<Granularity>
          label="Período da consolidação"
          value={granularity}
          onChange={setGranularity}
          options={GRANULARITY_OPTIONS}
        />
        <Field label="Ano">
          <Select value={year} onChange={(event) => setYear(Number(event.target.value))}>
            {yearOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <FilterChips<StatementKind>
        label="Demonstração"
        value={kind}
        onChange={setKind}
        options={(['dre', 'dfc', 'bp'] as const).map((id) => ({ id, label: STATEMENT_LABELS[id] }))}
      />

      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote?.status !== 'ready' && remote?.status !== 'error' ? (
        <LoadingSkeleton variant="table" rows={6} />
      ) : null}
      {remote?.status === 'ready' && periods.length === 0 ? (
        <EmptyState title="Nenhuma apuração fechada neste ano">
          Só a apuração fechada entra na consolidação. Feche os meses na aba Apurações.
        </EmptyState>
      ) : null}
      {periods.length > 0 ? (
        <>
          {incomplete.length > 0 ? (
            <p className="flex flex-wrap items-center gap-2 text-body-md text-ink-secondary">
              Períodos com meses ainda não fechados:
              {incomplete.map((period) => (
                <Pill key={period.periodo} tone="tag">
                  {period.rotulo}: {period.meses_fechados.length} de {period.meses_esperados} meses
                </Pill>
              ))}
            </p>
          ) : null}
          <DataTable<Row>
            caption={`${STATEMENT_LABELS[kind]} consolidada por período`}
            rows={rows}
            getRowKey={(row) => row.key}
            maxHeight="none"
            columns={columns}
          />
          {kind === 'bp' ? <BalanceNote balance={lastBalance} /> : null}
        </>
      ) : null}
    </section>
  );
}
