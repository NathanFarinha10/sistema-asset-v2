'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  CONTRACT_ROLES,
  FIXED_ROLES,
  contractFormSchema,
  type ContractForm,
  type ServedFund,
} from '../schemas/provider.schemas';
import { addContract } from '../services/provider.service';
import { ROLE_LABELS } from '../utils/providerLabels';

export interface ContractDialogProps {
  cnpj: string;
  providerName: string;
  /** As funções que o prestador já exerce nos fundos: a primeira vem escolhida. */
  roles: readonly string[];
  /** Os fundos que ele atende: o contrato pode ser de um deles. */
  funds: readonly ServedFund[];
  onClose: () => void;
  onSaved: () => void;
}

/** Registra um contrato do prestador: geral ou de um fundo só, com vigência e nível de serviço. */
export function ContractDialog({
  cnpj,
  providerName,
  roles,
  funds,
  onClose,
  onSaved,
}: ContractDialogProps) {
  const firstRole = FIXED_ROLES.find((role) => roles.includes(role)) ?? FIXED_ROLES[0];
  const [form, setForm] = useState<ContractForm>({
    funcao: firstRole,
    outra_funcao: '',
    fundo_id: '',
    referencia: '',
    inicio: '',
    fim: '',
    aviso_previo_dias: '',
    nivel_de_servico: '',
    observacoes: '',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<ContractForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = contractFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addContract(cnpj, parsed.data);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O contrato não foi registrado.',
      });
    }
  };

  return (
    <Modal
      title="Novo contrato"
      subtitle={providerName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Registrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Função que o contrato cobre">
            <Select
              value={form.funcao}
              onChange={(event) => {
                const role = CONTRACT_ROLES.find((item) => item === event.target.value);
                if (role) set({ funcao: role });
              }}
            >
              {CONTRACT_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fundo" hint="Em branco: o contrato vale para mais de um fundo.">
            <Select
              value={form.fundo_id}
              onChange={(event) => set({ fundo_id: event.target.value })}
            >
              <option value="">Mais de um fundo</option>
              {funds.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {form.funcao === 'outro' ? (
          <Field label="O que o prestador faz?" hint="Por exemplo: Assessor jurídico.">
            <TextInput
              maxLength={80}
              value={form.outra_funcao}
              onChange={(event) => set({ outra_funcao: event.target.value })}
            />
          </Field>
        ) : null}
        <Field label="Número ou título do contrato">
          <TextInput
            value={form.referencia}
            onChange={(event) => set({ referencia: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Começa em" hint="Em branco: hoje.">
            <DateInput
              value={form.inicio}
              onChange={(event) => set({ inicio: event.target.value })}
            />
          </Field>
          <Field label="Termina em" hint="Em branco: prazo indeterminado.">
            <DateInput value={form.fim} onChange={(event) => set({ fim: event.target.value })} />
          </Field>
          <Field label="Aviso prévio (dias)">
            <TextInput
              className="tnum"
              inputMode="numeric"
              value={form.aviso_previo_dias}
              onChange={(event) => set({ aviso_previo_dias: event.target.value })}
            />
          </Field>
        </div>
        <Field
          label="Nível de serviço"
          hint="O que foi combinado, por exemplo: carteira até as 20h, D+0."
        >
          <TextArea
            rows={3}
            value={form.nivel_de_servico}
            onChange={(event) => set({ nivel_de_servico: event.target.value })}
          />
        </Field>
        <Field label="Observações">
          <TextArea
            rows={2}
            value={form.observacoes}
            onChange={(event) => set({ observacoes: event.target.value })}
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
