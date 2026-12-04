'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Modal } from '@/shared/components/ui/Modal';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { InstrumentProfile, ProfileField } from '../schemas/profile.schemas';
import { getInstrumentProfile, updateInstrumentProfile } from '../services/instrument.service';
import {
  appliesTo,
  applicableFields,
  filledCount,
  formatProfileValue,
  formValues,
  pendingCount,
  pendingSuggestion,
  profilePatch,
  remunerationText,
  suggestionNote,
  toFormValues,
  type ProfileFormValue,
} from '../utils/profileView';

import { SuggestionTag } from './SuggestionTag';

const loadProfile = (key: string) => getInstrumentProfile(key.split('#')[0]);

const INPUT_HINTS: Partial<Record<ProfileField['tipo'], string>> = {
  cnpj: 'Só os números ou com pontuação.',
  money: 'Em reais. Ex.: 1.500.000,00',
  percent: 'Em %. Ex.: 7,25',
};

function FieldInput({
  field,
  value,
  note,
  onChange,
}: {
  field: ProfileField;
  value: ProfileFormValue;
  /** O que a fonte (XML, servicer) diz deste campo, quando diz. */
  note: string | null;
  onChange: (value: ProfileFormValue) => void;
}) {
  const hint = [field.dica ?? INPUT_HINTS[field.tipo], note].filter(Boolean).join(' ') || undefined;
  const text = typeof value === 'string' ? value : '';
  if (field.tipo === 'boolean') {
    return (
      <Field label={field.nome} hint={hint}>
        <Select
          value={value === true ? 'sim' : value === false ? 'nao' : ''}
          onChange={(event) =>
            onChange(event.target.value === '' ? null : event.target.value === 'sim')
          }
        >
          <option value="">Não informado</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </Select>
      </Field>
    );
  }
  if (field.tipo === 'enum') {
    return (
      <Field label={field.nome} hint={hint}>
        <Select value={text} onChange={(event) => onChange(event.target.value)}>
          <option value="">Não informado</option>
          {(field.opcoes ?? []).map((option) => (
            <option key={option.id} value={option.id}>
              {option.nome}
            </option>
          ))}
        </Select>
      </Field>
    );
  }
  if (field.tipo === 'date') {
    return (
      <Field label={field.nome} hint={hint}>
        <DateInput value={text} onChange={(event) => onChange(event.target.value)} />
      </Field>
    );
  }
  if (field.tipo === 'longtext') {
    return (
      <Field label={field.nome} hint={hint} className="sm:col-span-2">
        <TextArea rows={3} value={text} onChange={(event) => onChange(event.target.value)} />
      </Field>
    );
  }
  const numeric = ['integer', 'decimal', 'money', 'percent', 'cnpj'].includes(field.tipo);
  return (
    <Field label={field.nome} hint={hint}>
      <TextInput
        className={numeric ? 'tnum' : undefined}
        inputMode={numeric && field.tipo !== 'cnpj' ? 'decimal' : undefined}
        value={text}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function ProfileModal({
  instrumentId,
  instrumentName,
  profile,
  onClose,
  onSaved,
}: {
  instrumentId: string;
  instrumentName: string;
  profile: InstrumentProfile;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(() => toFormValues(profile));
  const values = formValues(profile, form);
  const indexerField = profile.grupos
    .flatMap((group) => group.campos)
    .find((field) => field.chave === 'indexador');
  const indexerLabel = (id: string) =>
    indexerField?.opcoes?.find((option) => option.id === id)?.nome ?? id;
  const [from, setFrom] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const submit = async () => {
    const patch = profilePatch(profile, form);
    if (Object.keys(patch).length === 0) {
      setState({ busy: false, error: 'Nada mudou.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await updateInstrumentProfile(instrumentId, patch, from || null);
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A ficha não foi salva.',
      });
    }
  };
  return (
    <Modal
      title="Editar características"
      subtitle={`${instrumentName}: o que o XML ou a servicer já informa vem preenchido, com a origem embaixo do campo; confira e corrija o que estiver errado. Ao salvar, cada campo guarda a sua fonte; a versão anterior fica no histórico.`}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {profile.grupos.map((group) => {
          // O campo que não se aplica (o % do indexador de um prefixado) some, e vai em branco.
          const visible = group.campos.filter((field) => appliesTo(field, values));
          if (visible.length === 0) return null;
          const reading = group.campos.some((field) => field.chave === 'taxa')
            ? remunerationText(values, indexerLabel)
            : null;
          return (
            <fieldset key={group.id} className="flex flex-col gap-3">
              <legend className="mb-2 text-heading-sm text-ink-heading">{group.nome}</legend>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {visible.map((field) => (
                  <FieldInput
                    key={field.chave}
                    field={field}
                    value={form[field.chave] ?? null}
                    note={suggestionNote(profile, field, form[field.chave] ?? null)}
                    onChange={(value) =>
                      setForm((current) => ({ ...current, [field.chave]: value }))
                    }
                  />
                ))}
              </div>
              {reading ? (
                <p className="text-body-md text-ink-secondary">
                  Lê-se: <strong className="font-medium text-ink">{reading}</strong>
                </p>
              ) : null}
            </fieldset>
          );
        })}
        <Field label="Vale a partir de" hint="Em branco, a partir de agora.">
          <DateInput value={from} onChange={(event) => setFrom(event.target.value)} />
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

/**
 * Aba Características da ficha do instrumento: os campos próprios do tipo (pedido do usuário de
 * 16/11/2026), por grupo. Mostra só o que está preenchido, com a contagem do grupo.
 */
export function InstrumentProfileSection({
  instrumentId,
  instrumentName,
  canEdit,
}: {
  instrumentId: string;
  instrumentName: string;
  canEdit: boolean;
}) {
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const remote = useRemote(`${instrumentId}#${version}`, loadProfile);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const profile = remote.data;
  const anyFilled = Object.keys(profile.valores).length > 0;
  const pending = pendingCount(profile);
  const pendingNote =
    pending === 0
      ? null
      : `${pending} ${pending === 1 ? 'campo vem' : 'campos vêm'} do XML ou da servicer e ainda ${pending === 1 ? 'não foi salvo' : 'não foram salvos'}: abra a edição para conferir.`;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-ink-mute">
          {[
            anyFilled && profile.vigente_desde
              ? `Valendo desde ${formatDate(profile.vigente_desde)}.`
              : pending === 0
                ? 'Nada preenchido ainda.'
                : null,
            pendingNote,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
        {canEdit ? (
          <Button size="sm" onClick={() => setEditing(true)}>
            {anyFilled ? 'Editar características' : 'Preencher características'}
          </Button>
        ) : null}
      </div>
      {profile.grupos.map((group) => {
        const { filled, total } = filledCount(group, profile);
        const shown = applicableFields(group, profile).filter(
          (field) =>
            profile.valores[field.chave] !== undefined ||
            pendingSuggestion(profile, field.chave) !== undefined
        );
        if (total === 0) return null;
        return (
          <PanelSection key={group.id} title={`${group.nome} · ${filled} de ${total}`}>
            {shown.length === 0 ? (
              <p className="text-body-md text-ink-mute">Nenhum campo preenchido.</p>
            ) : (
              <FactList
                items={shown.map((field) => {
                  const suggestion = pendingSuggestion(profile, field.chave);
                  const value = profile.valores[field.chave] ?? suggestion?.valor;
                  return [
                    field.nome,
                    <span key={field.chave} className="flex flex-wrap items-center gap-2">
                      <span className="tnum">{formatProfileValue(field, value)}</span>
                      {suggestion ? <SuggestionTag suggestion={suggestion} /> : null}
                    </span>,
                  ];
                })}
              />
            )}
          </PanelSection>
        );
      })}
      {editing ? (
        <ProfileModal
          instrumentId={instrumentId}
          instrumentName={instrumentName}
          profile={profile}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </div>
  );
}
