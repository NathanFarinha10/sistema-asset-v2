'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { EquityProject, FlowAdjustmentItem } from '../schemas/equity.schemas';
import { adjustFlow, releaseFlowAdjustment } from '../services/equity.service';
import {
  FLOW_RUBRIC_GROUPS,
  FLOW_RUBRICS,
  flowRubricLabel,
  formatMonth,
  parseAmount,
  type FlowRubricGroup,
} from '../utils/equityView';

/** As rubricas em unidades (contagem) não levam moeda. */
const UNIT_RUBRICS = new Set(['unidades_vendidas', 'unidades_distratadas', 'estoque']);
const formatCell = (rubric: string, value: number | null) =>
  UNIT_RUBRICS.has(rubric) ? formatNumber(value) : formatCurrency(value);

const keyOf = (month: string, rubric: string) => `${month}|${rubric}`;
const toInput = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

interface Cell {
  month: string;
  rubric: string;
}

/**
 * A planilha do projeto no sistema (ADR 0013): o fluxo mensal por rubrica, com os ajustes do
 * analista por cima da base. Quem pode ajustar clica na célula, informa o valor e o motivo; a célula
 * ajustada leva o selo "manual" e a planilha reimportada não a apaga. Soltar o ajuste devolve a
 * célula ao valor da base. A projeção, os books e a obra recalculam a partir da série ajustada.
 */
export function ProjectFlowSheet({
  project,
  id,
  canAdjust,
  onChanged,
}: {
  project: EquityProject;
  id: string;
  canAdjust: boolean;
  onChanged: () => void;
}) {
  const [group, setGroup] = useState<FlowRubricGroup>('receita');
  const [cell, setCell] = useState<Cell | null>(null);

  const adjusted = new Map(project.ajustes.map((a) => [keyOf(a.mes, a.rubrica), a]));
  const rubrics = FLOW_RUBRICS.filter((rubric) => rubric.group === group);

  return (
    <>
      <Card
        title="Planilha do projeto"
        description={
          canAdjust
            ? 'O fluxo mensal por rubrica. Clique numa célula para ajustar o valor: o ajuste fica com seu motivo e autor, vale por cima da planilha e sobrevive à reimportação.'
            : 'O fluxo mensal por rubrica, com os ajustes do analista por cima da planilha.'
        }
      >
        <div className="flex flex-col gap-4">
          <FilterChips
            label="Grupo de rubricas"
            value={group}
            onChange={setGroup}
            options={FLOW_RUBRIC_GROUPS.map((item) => ({ id: item.id, label: item.label }))}
          />
          <DataTable
            caption={`Planilha do projeto: ${group}`}
            rows={project.fluxo}
            getRowKey={(row) => row.mes}
            maxHeight={420}
            stickyFirstColumn
            columns={[
              { key: 'mes', header: 'Mês', numeric: true, render: (row) => formatMonth(row.mes) },
              ...rubrics.map((rubric) => ({
                key: rubric.id,
                header: rubric.label,
                numeric: true,
                width: '9rem',
                render: (row: EquityProject['fluxo'][number]) => {
                  const mine = adjusted.get(keyOf(row.mes, rubric.id));
                  const text = formatCell(rubric.id, row.valores[rubric.id] ?? null);
                  const seal = mine ? <StatusSeal status="manual" compact /> : null;
                  if (!canAdjust)
                    return (
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {seal}
                        {text}
                      </span>
                    );
                  return (
                    <button
                      type="button"
                      aria-label={`Ajustar ${rubric.label} de ${formatMonth(row.mes)}`}
                      onClick={() => setCell({ month: row.mes, rubric: rubric.id })}
                      className={cn(
                        'tnum inline-flex cursor-pointer items-center justify-end gap-1.5 rounded px-1.5 py-0.5 hover:bg-canvas-soft',
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                      )}
                    >
                      {seal}
                      {text}
                    </button>
                  );
                },
              })),
            ]}
          />
        </div>
      </Card>

      <Card
        title="Ajustes do analista"
        description="O que o analista pôs por cima da planilha. A célula volta ao valor da planilha quando o ajuste é solto; o histórico fica."
      >
        <DataTable
          caption="Ajustes do analista"
          rows={project.ajustes}
          getRowKey={(row) => keyOf(row.mes, row.rubrica)}
          emptyMessage="Nenhum ajuste: o fluxo é o da planilha."
          maxHeight={320}
          columns={[
            { key: 'mes', header: 'Mês', numeric: true, render: (row) => formatMonth(row.mes) },
            { key: 'rubrica', header: 'Rubrica', render: (row) => flowRubricLabel(row.rubrica) },
            {
              key: 'valor',
              header: 'Ajustado',
              numeric: true,
              render: (row) => formatCell(row.rubrica, row.valor),
            },
            {
              key: 'base',
              header: 'Planilha hoje',
              numeric: true,
              render: (row) => (
                <span className="inline-flex items-center justify-end gap-2">
                  {row.planilha_mudou ? <Pill tone="overdue">mudou</Pill> : null}
                  {formatCell(row.rubrica, row.base_agora)}
                </span>
              ),
            },
            { key: 'motivo', header: 'Motivo', width: '18rem', render: (row) => row.motivo },
            { key: 'por', header: 'Ajustado por', render: (row) => row.ajustado_por ?? '—' },
            {
              key: 'em',
              header: 'Em',
              numeric: true,
              render: (row) => formatDate(row.ajustado_em),
            },
          ]}
        />
      </Card>

      {cell ? (
        <AdjustModal
          id={id}
          cell={cell}
          project={project}
          current={adjusted.get(keyOf(cell.month, cell.rubric)) ?? null}
          onClose={() => setCell(null)}
          onSaved={() => {
            setCell(null);
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}

function AdjustModal({
  id,
  cell,
  project,
  current,
  onClose,
  onSaved,
}: {
  id: string;
  cell: Cell;
  project: EquityProject;
  current: FlowAdjustmentItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const row = project.fluxo.find((item) => item.mes === cell.month);
  const shown = row?.valores[cell.rubric] ?? null;
  const base = current ? current.base_agora : shown;
  const [value, setValue] = useState(toInput(shown));
  const [reason, setReason] = useState(current?.motivo ?? '');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const run = async (action: () => Promise<void>, failure: string) => {
    setState({ busy: true, error: null });
    try {
      await action();
      onSaved();
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : failure });
    }
  };

  const save = () => {
    const amount = parseAmount(value);
    if (!Number.isFinite(amount)) {
      setState({ busy: false, error: 'Informe o valor da célula.' });
      return;
    }
    if (reason.trim().length < 3) {
      setState({ busy: false, error: 'Diga por que o valor mudou.' });
      return;
    }
    void run(
      () =>
        adjustFlow(id, {
          mes: cell.month,
          rubrica: cell.rubric,
          valor: amount,
          motivo: reason.trim(),
        }),
      'O ajuste não foi gravado.'
    );
  };

  return (
    <Modal
      open
      title={`${flowRubricLabel(cell.rubric)} · ${formatMonth(cell.month)}`}
      subtitle="O ajuste vale por cima da planilha e fica com o motivo e o autor. A planilha reimportada não o apaga."
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          {current ? (
            <Button
              disabled={state.busy}
              onClick={() =>
                void run(
                  () => releaseFlowAdjustment(id, cell.month, cell.rubric),
                  'O ajuste não foi solto.'
                )
              }
            >
              Voltar ao valor da planilha
            </Button>
          ) : null}
          <Button variant="primary" onClick={save} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar ajuste'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          Valor da planilha:{' '}
          <span className="tnum font-medium text-ink-heading">{formatCell(cell.rubric, base)}</span>
          {current ? (
            <>
              {' '}
              · ajustado por {current.ajustado_por ?? '—'} em {formatDate(current.ajustado_em)}
            </>
          ) : null}
        </p>
        {current?.planilha_mudou ? (
          <p role="alert" className="text-body-md text-overdue">
            A planilha mudou esta célula depois do ajuste (era{' '}
            {formatCell(cell.rubric, current.base_quando_ajustou)}). Confira se o ajuste ainda vale.
          </p>
        ) : null}
        <Field label="Valor ajustado" hint="Custo e saída com sinal negativo, como na planilha.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        <Field label="Motivo do ajuste">
          <TextArea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
