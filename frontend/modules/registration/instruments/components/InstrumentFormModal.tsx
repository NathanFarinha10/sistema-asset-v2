'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { DESKS } from '@/shared/config/navigation';

import {
  instrumentFormSchema,
  type InstrumentDetail,
  type InstrumentForm,
} from '../schemas/instrument.schemas';
import {
  createInstrument,
  updateInstrument,
  type InstrumentPayload,
} from '../services/instrument.service';
import {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  INSTRUMENT_CATEGORIES,
  MANUAL_IDENTIFIER_KINDS,
} from '../types/instrument.types';

export interface InstrumentFormModalProps {
  /** O instrumento em edição; ausente = novo instrumento. */
  instrument?: InstrumentDetail;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/**
 * Novo instrumento ou edição dos campos. Na edição só vai para a API o que mudou, e a mudança
 * vale a partir da data informada (em branco, agora): a versão anterior fica no histórico.
 */
export function InstrumentFormModal({ instrument, onClose, onSaved }: InstrumentFormModalProps) {
  const editing = Boolean(instrument);
  const [form, setForm] = useState<InstrumentForm>({
    nome: instrument?.nome ?? '',
    categoria: instrument?.categoria ?? '',
    mesa: instrument?.mesa ?? '',
    emissor_cnpj: instrument?.emissor_cnpj ?? '',
    observacoes: instrument?.observacoes ?? '',
    vigente_desde: '',
  });
  const [identifier, setIdentifier] = useState({ tipo: '', valor: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<InstrumentForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const hint = MANUAL_IDENTIFIER_KINDS.find((kind) => kind.id === identifier.tipo)?.hint;

  const submit = async () => {
    const parsed = instrumentFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const data = parsed.data;
    setState({ busy: true, error: null });
    try {
      if (instrument) {
        const payload: InstrumentPayload = {};
        if (data.nome !== instrument.nome) payload.nome = data.nome;
        if (data.categoria !== instrument.categoria) payload.categoria = data.categoria;
        if (data.mesa && data.mesa !== instrument.mesa) payload.mesa = data.mesa;
        if (data.emissor_cnpj !== (instrument.emissor_cnpj ?? '')) {
          payload.emissor_cnpj = data.emissor_cnpj || null;
        }
        if (data.observacoes !== (instrument.observacoes ?? '')) {
          payload.observacoes = data.observacoes || null;
        }
        if (Object.keys(payload).length === 0) {
          setState({ busy: false, error: 'Nada mudou.' });
          return;
        }
        await updateInstrument(instrument.id, {
          ...payload,
          vigente_desde: data.vigente_desde || null,
        });
        onSaved(instrument.id);
      } else {
        const id = await createInstrument({
          nome: data.nome,
          categoria: data.categoria,
          ...(data.mesa ? { mesa: data.mesa } : {}),
          emissor_cnpj: data.emissor_cnpj || null,
          observacoes: data.observacoes || null,
          vigente_desde: data.vigente_desde || null,
          identificadores:
            identifier.tipo && identifier.valor.trim()
              ? [{ tipo: identifier.tipo, valor: identifier.valor.trim() }]
              : [],
        });
        onSaved(id);
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O instrumento não foi salvo.',
      });
    }
  };

  return (
    <Modal
      title={editing ? 'Editar instrumento' : 'Novo instrumento'}
      subtitle={
        editing
          ? 'A versão anterior fica no histórico, com quem mudou e quando.'
          : 'O papel, independente de quem o detém. O molde sai da categoria.'
      }
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : editing ? 'Salvar' : 'Criar instrumento'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Nome">
          <TextInput value={form.nome} onChange={(event) => set({ nome: event.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Categoria">
            <Select
              value={form.categoria}
              onChange={(event) => set({ categoria: event.target.value })}
            >
              <option value="">Escolha a categoria</option>
              {INSTRUMENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mesa" hint={editing ? undefined : 'Em branco, a mesa da categoria.'}>
            <Select value={form.mesa} onChange={(event) => set({ mesa: event.target.value })}>
              {editing ? null : <option value="">Pela categoria</option>}
              {DESKS.map((desk) => (
                <option key={desk.id} value={desk.id}>
                  {desk.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Emissor (CNPJ)" hint="Só os números ou com pontuação.">
            <TextInput
              className="tnum"
              value={form.emissor_cnpj}
              onChange={(event) => set({ emissor_cnpj: event.target.value })}
            />
          </Field>
          <Field
            label={editing ? 'Vale a partir de' : 'Vigente desde'}
            hint="Em branco, a partir de agora."
          >
            <DateInput
              value={form.vigente_desde}
              onChange={(event) => set({ vigente_desde: event.target.value })}
            />
          </Field>
        </div>
        {editing ? null : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Identificador" hint="Opcional; outros entram depois, na ficha.">
              <Select
                value={identifier.tipo}
                onChange={(event) => setIdentifier({ ...identifier, tipo: event.target.value })}
              >
                <option value="">Sem identificador por enquanto</option>
                {MANUAL_IDENTIFIER_KINDS.filter((kind) => kind.id !== 'rotulo_fonte').map(
                  (kind) => (
                    <option key={kind.id} value={kind.id}>
                      {IDENTIFIER_KIND_LABELS[kind.id]}
                    </option>
                  )
                )}
              </Select>
            </Field>
            {identifier.tipo ? (
              <Field label="Valor" hint={hint ? `Ex.: ${hint}` : undefined}>
                <TextInput
                  className="tnum"
                  value={identifier.valor}
                  onChange={(event) => setIdentifier({ ...identifier, valor: event.target.value })}
                />
              </Field>
            ) : null}
          </div>
        )}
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
