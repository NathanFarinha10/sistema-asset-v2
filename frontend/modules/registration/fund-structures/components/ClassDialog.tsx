'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { classFormSchema, type ClassForm, type FundClass } from '../schemas/fund.schemas';
import {
  createClass,
  endClass,
  requestClassKind,
  updateClass,
  type ClassPayload,
} from '../services/fund.service';
import { CLASS_KIND_LABELS } from '../types/fund.types';

type Busy = { busy: boolean; error: string | null; notice?: boolean };
const IDLE: Busy = { busy: false, error: null };
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'A ação falhou.');
const feeText = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));
const feeNumber = (value: string): number | null => (value === '' ? null : Number(value));

export interface ClassDialogProps {
  fundId: string;
  fundName: string;
  /** A subclasse em edição; ausente = nova subclasse. */
  fundClass?: FundClass;
  onClose: () => void;
  onChanged: () => void;
}

/**
 * Nova subclasse, ou a subclasse aberta para editar: nome, ISIN e taxas valem na hora; encerrar pede
 * a data; mudar o tipo abre pedido de aprovação (o tipo define a senioridade na cascata).
 */
export function ClassDialog({ fundId, fundName, fundClass, onClose, onChanged }: ClassDialogProps) {
  const isin = fundClass?.identificadores.find((i) => i.tipo === 'isin')?.valor ?? '';
  const [form, setForm] = useState<ClassForm>({
    nome: fundClass?.nome ?? '',
    tipo: fundClass?.tipo ?? '',
    isin,
    taxa_gestao: feeText(fundClass?.taxas.gestao ?? null),
    taxa_administracao: feeText(fundClass?.taxas.administracao ?? null),
    taxa_custodia: feeText(fundClass?.taxas.custodia ?? null),
    vigente_desde: '',
  });
  const [endedOn, setEndedOn] = useState('');
  const [kind, setKind] = useState({ tipo: '', motivo: '' });
  const [state, setState] = useState<Busy>(IDLE);
  const set = (change: Partial<ClassForm>) => setForm((current) => ({ ...current, ...change }));

  const run = async (action: () => Promise<void>, after: 'close' | 'notice') => {
    setState({ busy: true, error: null });
    try {
      await action();
      if (after === 'notice') setState({ busy: false, error: null, notice: true });
      else onChanged();
    } catch (error) {
      setState({ busy: false, error: messageOf(error) });
    }
  };

  const save = () => {
    const parsed = classFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const data = parsed.data;
    const fees = {
      gestao: feeNumber(data.taxa_gestao),
      administracao: feeNumber(data.taxa_administracao),
      custodia: feeNumber(data.taxa_custodia),
    };
    if (!fundClass) {
      void run(
        () =>
          createClass(fundId, {
            nome: data.nome,
            tipo: data.tipo,
            isin: data.isin.toUpperCase() || null,
            taxas: fees,
            vigente_desde: data.vigente_desde || null,
          }),
        'close'
      );
      return;
    }
    const payload: ClassPayload = {};
    if (data.nome !== fundClass.nome) payload.nome = data.nome;
    if (data.isin && data.isin.toUpperCase() !== isin) payload.isin = data.isin.toUpperCase();
    const changedFees = Object.fromEntries(
      Object.entries(fees).filter(
        ([key, value]) => value !== fundClass.taxas[key as keyof typeof fees]
      )
    );
    if (Object.keys(changedFees).length > 0) payload.taxas = changedFees;
    if (Object.keys(payload).length === 0) {
      setState({ busy: false, error: 'Nada mudou.' });
      return;
    }
    void run(() => updateClass(fundClass.id, payload), 'close');
  };

  const open = fundClass && !fundClass.encerrada && !fundClass.vigente_ate;
  return (
    <Modal
      title={fundClass ? `Subclasse ${fundClass.nome}` : 'Nova subclasse'}
      subtitle={fundName}
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Fechar
          </Button>
          {fundClass && !open ? null : (
            <Button variant="primary" onClick={save} disabled={state.busy}>
              {state.busy ? 'Salvando…' : fundClass ? 'Salvar' : 'Criar subclasse'}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4" aria-label="Dados da subclasse">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nome" hint="Como a subclasse é lida: Sênior II, Mezanino I.">
              <TextInput
                value={form.nome}
                onChange={(event) => set({ nome: event.target.value })}
              />
            </Field>
            {fundClass ? (
              <Field label="Tipo" hint="O tipo muda por pedido de aprovação, abaixo.">
                <TextInput
                  disabled
                  readOnly
                  value={CLASS_KIND_LABELS[fundClass.tipo] ?? fundClass.tipo}
                />
              </Field>
            ) : (
              <Field label="Tipo">
                <Select value={form.tipo} onChange={(event) => set({ tipo: event.target.value })}>
                  <option value="">Escolha o tipo</option>
                  {Object.entries(CLASS_KIND_LABELS).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field
              label="ISIN da subclasse"
              hint={
                isin
                  ? 'Um ISIN novo é acrescentado; o anterior fica.'
                  : 'Opcional: entra quando chegar.'
              }
            >
              <TextInput
                className="tnum"
                value={form.isin}
                onChange={(event) => set({ isin: event.target.value })}
              />
            </Field>
            {fundClass ? null : (
              <Field label="Vigente desde" hint="Em branco, a partir de agora.">
                <DateInput
                  value={form.vigente_desde}
                  onChange={(event) => set({ vigente_desde: event.target.value })}
                />
              </Field>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Taxa de gestão" hint="% a.a.; em branco, a do fundo.">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.taxa_gestao}
                onChange={(event) => set({ taxa_gestao: event.target.value })}
              />
            </Field>
            <Field label="Taxa de administração">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.taxa_administracao}
                onChange={(event) => set({ taxa_administracao: event.target.value })}
              />
            </Field>
            <Field label="Taxa de custódia">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.taxa_custodia}
                onChange={(event) => set({ taxa_custodia: event.target.value })}
              />
            </Field>
          </div>
        </section>

        {open ? (
          <section className="flex flex-col gap-3" aria-label="Mudar o tipo">
            <h3 className="text-heading-md text-ink-heading">Mudar o tipo</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_1fr]">
              <Field label="Novo tipo">
                <Select
                  value={kind.tipo}
                  onChange={(event) => setKind({ ...kind, tipo: event.target.value })}
                >
                  <option value="">Escolha o tipo</option>
                  {Object.entries(CLASS_KIND_LABELS)
                    .filter(([id]) => id !== fundClass.tipo)
                    .map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Motivo">
                <TextArea
                  rows={2}
                  value={kind.motivo}
                  onChange={(event) => setKind({ ...kind, motivo: event.target.value })}
                />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button
                disabled={state.busy || !kind.tipo || kind.motivo.trim().length < 5}
                onClick={() =>
                  void run(
                    () => requestClassKind(fundClass.id, kind.tipo, kind.motivo.trim()),
                    'notice'
                  )
                }
              >
                Pedir mudança de tipo
              </Button>
            </div>
          </section>
        ) : null}

        {open ? (
          <section className="flex flex-col gap-3" aria-label="Encerrar a subclasse">
            <h3 className="text-heading-md text-ink-heading">Encerrar a subclasse</h3>
            <div className="flex flex-wrap items-end gap-3">
              <Field
                label="Encerrada em"
                hint="A subclasse continua na estrutura, marcada como encerrada."
              >
                <DateInput value={endedOn} onChange={(event) => setEndedOn(event.target.value)} />
              </Field>
              <Button
                disabled={state.busy || !endedOn}
                onClick={() => void run(() => endClass(fundClass.id, endedOn), 'close')}
              >
                Encerrar subclasse
              </Button>
            </div>
          </section>
        ) : null}

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.notice ? (
          <p role="status" className="text-body-md text-ink-secondary">
            O pedido de mudança de tipo foi aberto. Outra pessoa aprova em{' '}
            <Link
              className="text-primary underline-offset-2 hover:underline"
              href="/atividades/aprovacoes"
            >
              Atividades › Aprovações
            </Link>
            .
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
