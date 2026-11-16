import { Plus, Trash2 } from 'lucide-react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { formatCurrency } from '@/shared/utils/format';

import type { SimulatorContext } from '../schemas/simulator.schemas';
import {
  emptyFlow,
  emptyOperation,
  type FlowDraft,
  type OperationDraft,
} from '../utils/simulatorForm';

const MAX_OPERATIONS = 50;
const MAX_FLOWS = 20;

const GROUP = 'flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4';

export interface SimulatorEditorProps {
  context: SimulatorContext;
  operations: OperationDraft[];
  flows: FlowDraft[];
  onOperationsChange: (next: OperationDraft[]) => void;
  onFlowsChange: (next: FlowDraft[]) => void;
}

/**
 * O que se quer testar: operações hipotéticas (compra e venda) e fluxos de cota (captação e
 * resgate). Só digitação: nada aqui calcula.
 */
export function SimulatorEditor({
  context,
  operations,
  flows,
  onOperationsChange,
  onFlowsChange,
}: SimulatorEditorProps) {
  const updateOperation = (index: number, patch: Partial<OperationDraft>) =>
    onOperationsChange(operations.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const updateFlow = (index: number, patch: Partial<FlowDraft>) =>
    onFlowsChange(flows.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-label="Operações">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-heading-md text-ink-heading">Operações</h3>
          <Button
            size="sm"
            icon={<Plus size={14} aria-hidden="true" />}
            disabled={operations.length >= MAX_OPERATIONS}
            onClick={() => onOperationsChange([...operations, emptyOperation()])}
          >
            Adicionar operação
          </Button>
        </div>
        {operations.length === 0 ? (
          <p className="text-body-md text-ink-mute">
            Nenhuma operação. Adicione uma compra ou venda, ou simule só os fluxos de cota.
          </p>
        ) : null}
        {operations.map((operation, index) => (
          <OperationRow
            key={operation.key}
            number={index + 1}
            operation={operation}
            context={context}
            onChange={(patch) => updateOperation(index, patch)}
            onRemove={() => onOperationsChange(operations.filter((_, i) => i !== index))}
          />
        ))}
      </section>

      <section className="flex flex-col gap-3" aria-label="Fluxos de cota">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-heading-md text-ink-heading">Fluxos de cota</h3>
          <Button
            size="sm"
            icon={<Plus size={14} aria-hidden="true" />}
            disabled={flows.length >= MAX_FLOWS}
            onClick={() => onFlowsChange([...flows, emptyFlow()])}
          >
            Adicionar fluxo
          </Button>
        </div>
        {flows.length === 0 ? (
          <p className="text-body-md text-ink-mute">
            Sem fluxos. Inclua uma captação ou um resgate para ver o efeito na liquidez.
          </p>
        ) : null}
        {flows.map((flow, index) => (
          <div
            key={flow.key}
            role="group"
            aria-label={`Fluxo ${index + 1}`}
            className="grid grid-cols-1 items-end gap-3 rounded-lg border border-hairline bg-canvas p-4 sm:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <Field label="Tipo">
              <Select
                value={flow.type}
                onChange={(event) =>
                  updateFlow(index, { type: event.target.value as FlowDraft['type'] })
                }
              >
                <option value="resgate">Resgate</option>
                <option value="captacao">Captação</option>
              </Select>
            </Field>
            <Field label="Valor (R$)">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={flow.amount}
                onChange={(event) => updateFlow(index, { amount: event.target.value })}
              />
            </Field>
            <Field label="Data">
              <DateInput
                value={flow.date}
                onChange={(event) => updateFlow(index, { date: event.target.value })}
              />
            </Field>
            <Button
              variant="ghost"
              aria-label={`Remover fluxo ${index + 1}`}
              icon={<Trash2 size={16} aria-hidden="true" />}
              onClick={() => onFlowsChange(flows.filter((_, i) => i !== index))}
            />
          </div>
        ))}
      </section>
    </div>
  );
}

interface OperationRowProps {
  number: number;
  operation: OperationDraft;
  context: SimulatorContext;
  onChange: (patch: Partial<OperationDraft>) => void;
  onRemove: () => void;
}

function OperationRow({ number, operation, context, onChange, onRemove }: OperationRowProps) {
  const isSale = operation.side === 'venda';
  const isFree = !isSale && operation.free;

  return (
    <div role="group" aria-label={`Operação ${number}`} className={GROUP}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-body-md font-medium text-ink-secondary">Operação {number}</p>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Remover operação ${number}`}
          icon={<Trash2 size={16} aria-hidden="true" />}
          onClick={onRemove}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label="Lado">
          <Select
            value={operation.side}
            onChange={(event) =>
              onChange({
                side: event.target.value as OperationDraft['side'],
                instrumentId: '',
                free: false,
              })
            }
          >
            <option value="compra">Compra</option>
            <option value="venda">Venda</option>
          </Select>
        </Field>
        {isSale ? (
          <Field label="Ativo da carteira">
            <Select
              value={operation.instrumentId}
              onChange={(event) => onChange({ instrumentId: event.target.value })}
            >
              <option value="">Escolha…</option>
              {context.ativos_da_carteira.map((asset) => (
                <option key={asset.instrumento_id} value={asset.instrumento_id}>
                  {asset.nome} · {formatCurrency(asset.valor)}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field label="Instrumento do cadastro">
            <Select
              value={operation.instrumentId}
              disabled={isFree}
              onChange={(event) => onChange({ instrumentId: event.target.value })}
            >
              <option value="">Escolha…</option>
              {context.instrumentos.map((instrument) => (
                <option key={instrument.id} value={instrument.id}>
                  {instrument.nome}
                  {instrument.segmento
                    ? ` · ${context.segmentos.find((s) => s.id === instrument.segmento)?.nome ?? instrument.segmento}`
                    : ''}
                </option>
              ))}
            </Select>
          </Field>
        )}
      </div>

      {!isSale ? (
        <label className="flex items-center gap-2 text-body-md text-ink">
          <input
            type="checkbox"
            checked={operation.free}
            onChange={(event) => onChange({ free: event.target.checked, instrumentId: '' })}
          />
          Ativo livre (ainda fora do cadastro)
        </label>
      ) : null}

      {isFree ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Descrição do ativo">
            <TextInput
              value={operation.description}
              onChange={(event) => onChange({ description: event.target.value })}
            />
          </Field>
          <Field label="Segmento">
            <Select
              value={operation.segment}
              onChange={(event) => onChange({ segment: event.target.value })}
            >
              <option value="">Escolha…</option>
              {context.segmentos.map((segment) => (
                <option key={segment.id} value={segment.id}>
                  {segment.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="CNPJ do emissor"
            hint="Opcional. Sem ele, o emissor não entra na concentração."
          >
            <TextInput
              inputMode="numeric"
              className="tnum"
              value={operation.issuerCnpj}
              onChange={(event) => onChange({ issuerCnpj: event.target.value })}
            />
          </Field>
          <Field label="Indexador">
            <TextInput
              value={operation.indexer}
              onChange={(event) => onChange({ indexer: event.target.value })}
            />
          </Field>
          <Field label="Taxa (% a.a.)">
            <TextInput
              inputMode="decimal"
              className="tnum"
              value={operation.rate}
              onChange={(event) => onChange({ rate: event.target.value })}
            />
          </Field>
          <Field label="Vencimento">
            <DateInput
              value={operation.maturity}
              onChange={(event) => onChange({ maturity: event.target.value })}
            />
          </Field>
          <Field label="Prazo de liquidez (dias)">
            <TextInput
              inputMode="numeric"
              className="tnum"
              value={operation.liquidityDays}
              onChange={(event) => onChange({ liquidityDays: event.target.value })}
            />
          </Field>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Valor (R$)">
          <TextInput
            inputMode="decimal"
            className="tnum"
            value={operation.amount}
            onChange={(event) => onChange({ amount: event.target.value })}
          />
        </Field>
        <Field label="Quantidade">
          <TextInput
            inputMode="decimal"
            className="tnum"
            value={operation.quantity}
            onChange={(event) => onChange({ quantity: event.target.value })}
          />
        </Field>
        <Field label="Preço (R$)">
          <TextInput
            inputMode="decimal"
            className="tnum"
            value={operation.price}
            onChange={(event) => onChange({ price: event.target.value })}
          />
        </Field>
      </div>
      <p className="text-caption text-ink-mute">
        Informe o valor, ou a quantidade e o preço. Aceita vírgula decimal.
      </p>
    </div>
  );
}
