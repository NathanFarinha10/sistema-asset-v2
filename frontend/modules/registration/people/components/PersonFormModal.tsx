'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import {
  KYC_REGISTERED,
  PERSON_KINDS,
  RISK_LEVELS,
  type PersonDetail,
  type PersonForm,
} from '../schemas/person.schemas';
import { createPerson, updatePerson } from '../services/person.service';
import {
  buildCreatePayload,
  buildUpdatePatch,
  EMPTY_PERSON_FORM,
  formFromDetail,
} from '../utils/personForm';
import { KYC_LABELS, RISK_LABELS } from '../utils/personLabels';

const PEP_VALUES = ['sim', 'nao'] as const;

export interface PersonFormModalProps {
  /** A pessoa em edição; ausente = pessoa nova. */
  person?: PersonDetail;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/**
 * Pessoa nova ou edição. O tipo só se escolhe na criação; o documento só se informa enquanto a
 * pessoa não tem um. Na edição só vai para a API o que mudou.
 */
export function PersonFormModal({ person, onClose, onSaved }: PersonFormModalProps) {
  const [form, setForm] = useState<PersonForm>(person ? formFromDetail(person) : EMPTY_PERSON_FORM);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<PersonForm>) => setForm((current) => ({ ...current, ...change }));
  const canSetDocument = !person || !person.documento;
  const started = form.kyc_situacao !== 'nao_iniciado';
  const approved = form.kyc_situacao === 'aprovado';
  const documentLabel = form.tipo === 'pf' ? 'CPF' : 'CNPJ';

  const submit = async () => {
    if (!form.nome.trim()) {
      setState({ busy: false, error: 'Informe o nome.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      if (person) {
        const patch = buildUpdatePatch(person, form);
        if (Object.keys(patch).length === 0) {
          setState({ busy: false, error: 'Nada mudou.' });
          return;
        }
        await updatePerson(person.id, patch);
        onSaved(person.id);
      } else {
        onSaved(await createPerson(buildCreatePayload(form)));
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A pessoa não foi salva.',
      });
    }
  };

  return (
    <Modal
      title={person ? 'Editar pessoa' : 'Nova pessoa'}
      subtitle={
        person
          ? 'A versão anterior fica no histórico.'
          : 'O documento é opcional: sem ele a pessoa fica com a pendência "Sem documento".'
      }
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : person ? 'Salvar' : 'Criar pessoa'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {person ? null : (
            <Field label="Tipo">
              <Select
                value={form.tipo}
                onChange={(event) => set({ tipo: event.target.value === 'pj' ? 'pj' : 'pf' })}
              >
                {PERSON_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {kind === 'pf' ? 'Pessoa física (PF)' : 'Pessoa jurídica (PJ)'}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {canSetDocument ? (
            <Field
              label={documentLabel}
              hint={
                person
                  ? 'Depois de informado, o documento não muda.'
                  : 'Só os números ou com pontuação.'
              }
            >
              <TextInput
                className="tnum"
                value={form.documento}
                onChange={(event) => set({ documento: event.target.value })}
              />
            </Field>
          ) : null}
        </div>
        <Field label={form.tipo === 'pf' ? 'Nome' : 'Razão social'}>
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
        </Field>
        <Field label={form.tipo === 'pf' ? 'Nome social' : 'Nome fantasia'}>
          <TextInput
            value={form.nome_fantasia}
            onChange={(event) => set({ nome_fantasia: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="E-mail">
            <TextInput
              type="email"
              value={form.email}
              onChange={(event) => set({ email: event.target.value })}
            />
          </Field>
          <Field label="Telefone">
            <TextInput
              className="tnum"
              value={form.telefone}
              onChange={(event) => set({ telefone: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Observações">
          <TextArea
            rows={2}
            value={form.observacoes}
            onChange={(event) => set({ observacoes: event.target.value })}
          />
        </Field>

        <fieldset className="flex flex-col gap-4 rounded-lg border border-hairline p-4">
          <legend className="px-1 text-body-md font-medium text-ink-secondary">KYC</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Situação do KYC">
              <Select
                value={form.kyc_situacao}
                onChange={(event) =>
                  set({
                    kyc_situacao:
                      KYC_REGISTERED.find((item) => item === event.target.value) ?? 'nao_iniciado',
                  })
                }
              >
                {KYC_REGISTERED.map((status) => (
                  <option key={status} value={status}>
                    {KYC_LABELS[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Risco">
              <Select
                value={form.risco}
                onChange={(event) =>
                  set({ risco: RISK_LEVELS.find((item) => item === event.target.value) ?? '' })
                }
              >
                <option value="">Não avaliado</option>
                {RISK_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {RISK_LABELS[level]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field
              label="Data do KYC"
              hint={started ? undefined : 'Vale a partir de "Em análise".'}
            >
              <DateInput
                disabled={!started}
                value={started ? form.kyc_data : ''}
                onChange={(event) => set({ kyc_data: event.target.value })}
              />
            </Field>
            <Field label="Validade do KYC" hint={approved ? undefined : 'Só vale no KYC aprovado.'}>
              <DateInput
                disabled={!approved}
                value={approved ? form.kyc_validade : ''}
                onChange={(event) => set({ kyc_validade: event.target.value })}
              />
            </Field>
            <Field label="PEP">
              <Select
                value={form.pep}
                onChange={(event) =>
                  set({ pep: PEP_VALUES.find((item) => item === event.target.value) ?? '' })
                }
              >
                <option value="">Não avaliado</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </Select>
            </Field>
          </div>
          <p className="text-caption text-ink-mute">
            Fora de “Não iniciado” a data é obrigatória; o KYC aprovado pede também o risco.
          </p>
        </fieldset>

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
