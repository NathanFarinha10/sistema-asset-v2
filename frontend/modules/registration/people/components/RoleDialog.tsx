'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';

import {
  INVESTOR_PROFILES,
  PERSON_ROLES,
  roleFormSchema,
  SUITABILITY_LEVELS,
  type PersonOptions,
  type RoleForm,
} from '../schemas/person.schemas';
import {
  addRole,
  searchLegalEntities,
  searchPeople,
  type RolePayload,
} from '../services/person.service';
import {
  INVESTOR_PROFILE_LABELS,
  label,
  ROLE_LABELS,
  SUITABILITY_LABELS,
} from '../utils/personLabels';

export interface RoleDialogProps {
  personId: string;
  personName: string;
  options: PersonOptions | null;
  /** Data de hoje (AAAA-MM-DD), padrão do início do papel. */
  today: string;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Atribui um papel à pessoa. "Contato" pede a outra pessoa, de quem esta é contato; "cotista"
 * pede também a classe, o distribuidor, a conta, o perfil de investidor e o suitability.
 */
export function RoleDialog({
  personId,
  personName,
  options,
  today,
  onClose,
  onSaved,
}: RoleDialogProps) {
  const [form, setForm] = useState<RoleForm>({
    papel: 'cotista',
    detalhe: '',
    fundo_id: '',
    de_quem_id: '',
    desde: today,
    classe_id: '',
    distribuidor_id: '',
    conta: '',
    perfil_investidor: '',
    suitability: '',
    suitability_data: '',
  });
  const [target, setTarget] = useState<PickerOption | null>(null);
  const [distributor, setDistributor] = useState<PickerOption | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<RoleForm>) => setForm((current) => ({ ...current, ...change }));
  const isContact = form.papel === 'contato';
  const isShareholder = form.papel === 'cotista';
  const classes = options?.fundos.find((fund) => fund.id === form.fundo_id)?.classes ?? [];
  let classHint = 'Opcional: a classe de cotas em que a pessoa aplica.';
  if (!form.fundo_id) classHint = 'Escolha o fundo para ver as classes.';
  else if (classes.length === 0) classHint = 'O fundo escolhido não tem classe cadastrada.';
  const profiles = options?.perfis_de_investidor ?? INVESTOR_PROFILES;
  const suitabilities = options?.suitability ?? SUITABILITY_LEVELS;

  const submit = async () => {
    const parsed = roleFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (parsed.data.de_quem_id === personId) {
      setState({ busy: false, error: 'Uma pessoa não é contato de si mesma.' });
      return;
    }
    const data = parsed.data;
    const payload: RolePayload = { papel: data.papel, desde: data.desde };
    if (data.detalhe) payload.detalhe = data.detalhe;
    if (data.fundo_id) payload.fundo_id = data.fundo_id;
    if (data.papel === 'contato') payload.de_quem_id = data.de_quem_id;
    if (data.papel === 'cotista') {
      if (data.classe_id) payload.classe_id = data.classe_id;
      if (data.distribuidor_id) payload.distribuidor_id = data.distribuidor_id;
      if (data.conta) payload.conta = data.conta;
      if (data.perfil_investidor) payload.perfil_investidor = data.perfil_investidor;
      if (data.suitability) payload.suitability = data.suitability;
      if (data.suitability_data) payload.suitability_data = data.suitability_data;
    }
    setState({ busy: true, error: null });
    try {
      await addRole(personId, payload);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O papel não foi atribuído.',
      });
    }
  };

  return (
    <Modal
      title="Atribuir papel"
      subtitle={personName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Atribuir'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Papel">
            <Select
              value={form.papel}
              onChange={(event) => {
                const papel = PERSON_ROLES.find((role) => role === event.target.value);
                if (!papel) return;
                set({
                  papel,
                  de_quem_id: papel === 'contato' ? form.de_quem_id : '',
                  ...(papel === 'cotista'
                    ? {}
                    : {
                        classe_id: '',
                        distribuidor_id: '',
                        conta: '',
                        perfil_investidor: '',
                        suitability: '',
                        suitability_data: '',
                      }),
                });
                if (papel !== 'contato') setTarget(null);
                if (papel !== 'cotista') setDistributor(null);
              }}
            >
              {PERSON_ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Desde">
            <DateInput
              value={form.desde}
              onChange={(event) => set({ desde: event.target.value })}
            />
          </Field>
        </div>
        {isContact ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-body-md font-medium text-ink-secondary">Contato de</span>
            <SearchPicker
              label="Buscar a pessoa de quem esta é contato"
              placeholder="Nome ou documento, ao menos 2 letras"
              value={target}
              onChange={(value) => {
                setTarget(value);
                set({ de_quem_id: value?.id ?? '' });
              }}
              search={searchPeople}
              emptyMessage="Nenhuma pessoa com esse nome ou documento."
            />
          </div>
        ) : null}
        <Field label="Fundo" hint="Opcional: o fundo a que o papel se refere.">
          <Select
            value={form.fundo_id}
            onChange={(event) => set({ fundo_id: event.target.value, classe_id: '' })}
          >
            <option value="">Nenhum fundo</option>
            {(options?.fundos ?? []).map((fund) => (
              <option key={fund.id} value={fund.id}>
                {fund.nome}
              </option>
            ))}
          </Select>
        </Field>

        {isShareholder ? (
          <>
            <Field label="Classe" hint={classHint}>
              <Select
                value={form.classe_id}
                disabled={classes.length === 0}
                onChange={(event) => set({ classe_id: event.target.value })}
              >
                <option value="">Nenhuma classe</option>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nome}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="flex flex-col gap-1.5">
              <span className="text-body-md font-medium text-ink-secondary">Distribuidor</span>
              <SearchPicker
                label="Buscar o distribuidor (pessoa jurídica)"
                placeholder="Nome ou CNPJ, ao menos 2 letras"
                value={distributor}
                onChange={(value) => {
                  setDistributor(value);
                  set({ distribuidor_id: value?.id ?? '' });
                }}
                search={searchLegalEntities}
                emptyMessage="Nenhuma pessoa jurídica com esse nome ou CNPJ."
              />
              <span className="text-caption text-ink-mute">
                Opcional: a pessoa jurídica pela qual o cotista aplica.
              </span>
            </div>

            <Field
              label="Conta no distribuidor"
              hint="Opcional: guardada só com os 3 últimos caracteres à vista."
            >
              <TextInput
                className="tnum"
                autoComplete="off"
                value={form.conta}
                onChange={(event) => set({ conta: event.target.value })}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Perfil de investidor">
                <Select
                  value={form.perfil_investidor}
                  onChange={(event) => set({ perfil_investidor: event.target.value })}
                >
                  <option value="">Não informado</option>
                  {profiles.map((item) => (
                    <option key={item} value={item}>
                      {label(INVESTOR_PROFILE_LABELS, item)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Suitability">
                <Select
                  value={form.suitability}
                  onChange={(event) => set({ suitability: event.target.value })}
                >
                  <option value="">Não informado</option>
                  {suitabilities.map((item) => (
                    <option key={item} value={item}>
                      {label(SUITABILITY_LABELS, item)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Data do suitability">
                <DateInput
                  value={form.suitability_data}
                  onChange={(event) => set({ suitability_data: event.target.value })}
                />
              </Field>
            </div>
          </>
        ) : null}

        <Field label="Detalhe" hint="Opcional: o cargo, a função, a observação do papel.">
          <TextInput
            value={form.detalhe}
            onChange={(event) => set({ detalhe: event.target.value })}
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
