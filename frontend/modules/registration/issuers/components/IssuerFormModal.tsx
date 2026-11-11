'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { formatCnpj } from '@/shared/utils/format';

import {
  issuerFormSchema,
  type IssuerDetail,
  type IssuerForm,
  type IssuerOptions,
} from '../schemas/issuer.schemas';
import { createIssuer, updateIssuer, type IssuerPayload } from '../services/issuer.service';

export interface IssuerFormModalProps {
  /** O emissor em edição; ausente = novo emissor. */
  issuer?: IssuerDetail;
  options: IssuerOptions;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/**
 * Novo emissor ou edição: nome, grupo econômico, setor (das Classificações) e rating público.
 * Na edição só vai para a API o que mudou; mover para um grupo é trocar o grupo aqui.
 */
export function IssuerFormModal({ issuer, options, onClose, onSaved }: IssuerFormModalProps) {
  const [form, setForm] = useState<IssuerForm>({
    cnpj: issuer?.cnpj ?? '',
    nome: issuer?.nome ?? '',
    grupo_id: issuer?.grupo?.id ?? '',
    setor_id: issuer?.setor?.id ?? '',
    rating_publico: issuer?.rating_publico ?? '',
    rating_agencia: issuer?.rating_agencia ?? '',
    rating_data: issuer?.rating_data ?? '',
  });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<IssuerForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = issuerFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const data = parsed.data;
    const next = {
      nome: data.nome || null,
      grupo_id: data.grupo_id || null,
      setor_id: data.setor_id || null,
      rating_publico: data.rating_publico || null,
      rating_agencia: data.rating_publico ? data.rating_agencia || null : null,
      rating_data: data.rating_publico ? data.rating_data || null : null,
    };
    setState({ busy: true, error: null });
    try {
      if (issuer) {
        const before = {
          nome: issuer.nome,
          grupo_id: issuer.grupo?.id ?? null,
          setor_id: issuer.setor?.id ?? null,
          rating_publico: issuer.rating_publico,
          rating_agencia: issuer.rating_agencia,
          rating_data: issuer.rating_data,
        };
        const payload: IssuerPayload = {};
        for (const key of Object.keys(next) as (keyof typeof next)[]) {
          if (next[key] !== before[key]) payload[key] = next[key];
        }
        if (Object.keys(payload).length === 0) {
          setState({ busy: false, error: 'Nada mudou.' });
          return;
        }
        await updateIssuer(issuer.id, payload);
        onSaved(issuer.id);
      } else {
        onSaved(await createIssuer(data.cnpj, next));
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O emissor não foi salvo.',
      });
    }
  };

  return (
    <Modal
      title={issuer ? 'Editar emissor' : 'Novo emissor'}
      subtitle={
        issuer
          ? `CNPJ ${formatCnpj(issuer.cnpj) ?? issuer.cnpj}. A versão anterior fica no histórico.`
          : 'O emissor se identifica pelo CNPJ; o nome pode vir depois.'
      }
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : issuer ? 'Salvar' : 'Criar emissor'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {issuer ? null : (
          <Field label="CNPJ" hint="Só os números ou com pontuação.">
            <TextInput
              className="tnum"
              value={form.cnpj}
              onChange={(event) => set({ cnpj: event.target.value })}
            />
          </Field>
        )}
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Grupo econômico" hint="Grupo novo se cria na visão Grupos.">
            <Select
              value={form.grupo_id}
              onChange={(event) => set({ grupo_id: event.target.value })}
            >
              <option value="">Sem grupo</option>
              {options.grupos.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Setor" hint="A lista é a de Cadastro › Classificações.">
            <Select
              value={form.setor_id}
              onChange={(event) => set({ setor_id: event.target.value })}
            >
              <option value="">Sem setor</option>
              {options.setores.map((sector) => (
                <option key={sector.id} value={sector.id}>
                  {sector.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Rating público" hint="Como a agência escreve: brAA+.">
            <TextInput
              className="tnum"
              value={form.rating_publico}
              onChange={(event) => set({ rating_publico: event.target.value })}
            />
          </Field>
          <Field label="Agência">
            <TextInput
              value={form.rating_agencia}
              onChange={(event) => set({ rating_agencia: event.target.value })}
            />
          </Field>
          <Field label="Data do rating">
            <DateInput
              value={form.rating_data}
              onChange={(event) => set({ rating_data: event.target.value })}
            />
          </Field>
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
