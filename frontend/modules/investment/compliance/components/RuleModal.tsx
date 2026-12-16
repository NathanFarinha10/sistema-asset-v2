'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { todayIso } from '@/shared/lib/urlContext';

import type { ComplianceOverview, FundOption } from '../schemas/compliance.schemas';
import { createRule } from '../services/compliance.service';
import {
  buildRuleBody,
  defaultTarget,
  initialRuleForm,
  targetKind,
  type RuleForm,
} from '../utils/compliance';

export interface RuleModalProps {
  overview: ComplianceOverview;
  funds: FundOption[];
  /** Quando vem, a regra é deste fundo e a escolha do fundo fica travada. */
  fundId?: string;
  onClose: () => void;
  /** A regra foi cadastrada: a aba recarrega. */
  onDone: () => void;
}

interface SubmitState {
  busy: boolean;
  error: string | null;
  done: boolean;
}

/** Cadastra uma regra de regulamento, com a fonte e a cláusula de onde o limite vem. */
export function RuleModal({ overview, funds, fundId, onClose, onDone }: RuleModalProps) {
  const [form, setForm] = useState<RuleForm>(() => ({
    ...initialRuleForm(todayIso()),
    fundId: fundId ?? '',
  }));
  const [state, setState] = useState<SubmitState>({ busy: false, error: null, done: false });

  const set = <K extends keyof RuleForm>(key: K, value: RuleForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const classes = funds.find((fund) => fund.id === form.fundId)?.classes ?? [];
  const kind = targetKind(form.type);

  const submit = async () => {
    const built = buildRuleBody(form);
    if (!built.ok) {
      setState({ busy: false, error: built.message, done: false });
      return;
    }
    setState({ busy: true, error: null, done: false });
    try {
      await createRule(built.body);
      setState({ busy: false, error: null, done: true });
      onDone();
    } catch (error) {
      setState({
        busy: false,
        done: false,
        error: error instanceof Error ? error.message : 'A regra não foi cadastrada.',
      });
    }
  };

  return (
    <Modal
      open
      title="Nova regra"
      subtitle="A regra cadastrada vale no lugar da regra-modelo do mesmo tipo e alvo."
      className="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {state.done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Cadastrando…' : 'Cadastrar regra'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fundo">
            <Select
              value={form.fundId}
              disabled={state.done || fundId !== undefined}
              onChange={(event) =>
                setForm((current) => ({ ...current, fundId: event.target.value, classId: '' }))
              }
            >
              <option value="">Escolha o fundo…</option>
              {funds.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Subclasse">
            <Select
              value={form.classId}
              disabled={state.done || form.fundId === ''}
              onChange={(event) => set('classId', event.target.value)}
            >
              <option value="">O fundo inteiro</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Nome da regra">
          <TextInput
            value={form.name}
            disabled={state.done}
            onChange={(event) => set('name', event.target.value)}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tipo">
            <Select
              value={form.type}
              disabled={state.done}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  type: event.target.value,
                  target: defaultTarget(event.target.value),
                }))
              }
            >
              <option value="">Escolha o tipo…</option>
              {overview.tipos_de_regra.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>

          {kind === 'segment' ? (
            <Field label="Segmento">
              <Select
                value={form.target}
                disabled={state.done}
                onChange={(event) => set('target', event.target.value)}
              >
                <option value="">Escolha o segmento…</option>
                {overview.segmentos.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {kind === 'cnpj' ? (
            <Field label="CNPJ do emissor (opcional)" hint="Vazio vale para qualquer emissor.">
              <TextInput
                className="tnum"
                inputMode="numeric"
                value={form.target}
                disabled={state.done}
                onChange={(event) => set('target', event.target.value)}
              />
            </Field>
          ) : null}
          {kind === 'text' ? (
            <Field label="Indexador (opcional)" hint="Vazio vale para qualquer indexador.">
              <TextInput
                value={form.target}
                disabled={state.done}
                onChange={(event) => set('target', event.target.value)}
              />
            </Field>
          ) : null}
          {kind === 'count' ? (
            <Field label="Quantidade de emissores" hint="De 2 a 20.">
              <TextInput
                className="tnum"
                type="number"
                min={2}
                max={20}
                value={form.target}
                disabled={state.done}
                onChange={(event) => set('target', event.target.value)}
              />
            </Field>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Limite (% do PL)" hint="De 0 a 100.">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.limit}
              disabled={state.done}
              onChange={(event) => set('limit', event.target.value)}
            />
          </Field>
          <Field label="Severidade">
            <Select
              value={form.severity}
              disabled={state.done}
              onChange={(event) => set('severity', event.target.value)}
            >
              <option value="alerta">Alerta</option>
              <option value="bloqueante">Bloqueante</option>
            </Select>
          </Field>
          <Field label="Fonte">
            <Select
              value={form.source}
              disabled={state.done}
              onChange={(event) => set('source', event.target.value)}
            >
              <option value="">Escolha a fonte…</option>
              {overview.fontes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Cláusula" hint="O artigo ou a cláusula de onde o limite vem.">
          <TextInput
            value={form.clause}
            disabled={state.done}
            onChange={(event) => set('clause', event.target.value)}
          />
        </Field>
        <Field label="Observação (opcional)">
          <TextArea
            value={form.note}
            disabled={state.done}
            onChange={(event) => set('note', event.target.value)}
          />
        </Field>
        <Field label="Vigente desde">
          <DateInput
            value={form.since}
            disabled={state.done}
            onChange={(event) => set('since', event.target.value)}
          />
        </Field>

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.done ? (
          <p role="status" className="text-body-md text-success">
            Regra cadastrada.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
