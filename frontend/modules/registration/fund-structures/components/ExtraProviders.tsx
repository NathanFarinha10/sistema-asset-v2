'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';

import {
  extraProviderFormSchema,
  type ExtraProvider,
  type ExtraProviderForm,
} from '../schemas/fundExtras.schemas';
import { addExtraProvider, endExtraProvider, listExtraProviders } from '../services/fund.service';

const loadProviders = (key: string) => listExtraProviders(key.split('#')[0]);

const EMPTY_FORM: ExtraProviderForm = { cargo: '', cnpj: '', nome: '', desde: '' };

function ProviderModal({
  fundId,
  fundName,
  onClose,
  onSaved,
}: {
  fundId: string;
  fundName: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ExtraProviderForm>(EMPTY_FORM);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<ExtraProviderForm>) =>
    setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = extraProviderFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await addExtraProvider(fundId, {
        cargo: parsed.data.cargo,
        cnpj: parsed.data.cnpj,
        nome: parsed.data.nome,
        ...(parsed.data.desde ? { desde: parsed.data.desde } : {}),
      });
      onSaved();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O prestador não foi adicionado.',
      });
    }
  };

  return (
    <Modal
      title="Adicionar prestador"
      subtitle={fundName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : 'Adicionar prestador'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field
          label="O que o prestador faz no fundo"
          hint="Por exemplo: consultor imobiliário, assessor jurídico, agente fiduciário. Gestora, administrador, custodiante, auditor, escriturador e distribuidor têm campo próprio no formulário do fundo."
        >
          <TextInput value={form.cargo} onChange={(event) => set({ cargo: event.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[14rem_1fr]">
          <Field label="CNPJ" hint="Só os números ou com pontuação.">
            <TextInput
              className="tnum"
              value={form.cnpj}
              onChange={(event) => set({ cnpj: event.target.value })}
            />
          </Field>
          <Field label="Nome">
            <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
          </Field>
        </div>
        <Field label="Presta serviço desde" hint="Em branco: hoje.">
          <DateInput value={form.desde} onChange={(event) => set({ desde: event.target.value })} />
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

function ProviderRow({
  provider,
  canEdit,
  onChanged,
}: {
  provider: ExtraProvider;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = async () => {
    if (!confirming) {
      setConfirming(true);
      setError(null);
      return;
    }
    try {
      await endExtraProvider(provider.id);
      setConfirming(false);
      onChanged();
    } catch (failure) {
      setConfirming(false);
      setError(failure instanceof Error ? failure.message : 'O prestador não foi encerrado.');
    }
  };
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3">
      <div className="flex items-start justify-between gap-3">
        <div className={provider.vigente ? 'text-ink' : 'text-ink-mute'}>
          <span className="text-body-md">{provider.cargo}</span>
          <span className="ml-2 text-body-md text-ink-secondary">{provider.nome}</span>
        </div>
        {canEdit && provider.vigente ? (
          <Button
            size="sm"
            variant={confirming ? 'destructive' : 'ghost'}
            onClick={() => void end()}
          >
            {confirming ? 'Confirmar: encerrar' : 'Encerrar'}
          </Button>
        ) : null}
      </div>
      <span className="tnum text-caption text-ink-mute">
        {formatCnpj(provider.cnpj) ?? provider.cnpj} · desde {formatDate(provider.desde)}
        {provider.ate ? ` até ${formatDate(provider.ate)}` : ''}
      </span>
      {error ? (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}

/**
 * Os outros prestadores do fundo (27/11/2026), além dos seis da ficha: consultor, assessor jurídico,
 * agente fiduciário... O cargo é digitado e o prestador se identifica pelo CNPJ. Encerra-se com a
 * data; nunca se apaga.
 */
export function ExtraProviders({
  fundId,
  fundName,
  canEdit,
}: {
  fundId: string;
  fundName: string;
  canEdit: boolean;
}) {
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const remote = useRemote(`${fundId}#${version}`, loadProviders);
  const changed = () => setVersion((v) => v + 1);

  const rows = remote?.status === 'ready' ? remote.data : [];
  const current = rows.filter((p) => p.vigente);
  const past = rows.filter((p) => !p.vigente);

  return (
    <div className="flex flex-col gap-3">
      <h4 className="text-body-md font-medium text-ink-heading">Outros prestadores</h4>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={1} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote?.status === 'ready' && current.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum outro prestador registrado.</p>
      ) : null}
      {current.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {current.map((provider) => (
            <ProviderRow
              key={provider.id}
              provider={provider}
              canEdit={canEdit}
              onChanged={changed}
            />
          ))}
        </ul>
      ) : null}
      {canEdit ? (
        <div>
          <Button size="sm" onClick={() => setAdding(true)}>
            Adicionar prestador
          </Button>
        </div>
      ) : null}
      {past.length > 0 ? (
        <details className="text-caption text-ink-mute">
          <summary className="w-fit cursor-pointer">Encerrados ({past.length})</summary>
          <ul className="mt-3 flex flex-col gap-3">
            {past.map((provider) => (
              <ProviderRow
                key={provider.id}
                provider={provider}
                canEdit={false}
                onChanged={changed}
              />
            ))}
          </ul>
        </details>
      ) : null}
      {adding ? (
        <ProviderModal
          fundId={fundId}
          fundName={fundName}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            changed();
          }}
        />
      ) : null}
    </div>
  );
}
