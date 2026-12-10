'use client';

import { useState, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';

import { LEDGER_KINDS, type Proposal } from '../schemas/realEstate.schemas';
import {
  addLedgerEntry,
  createProposal,
  requestSale,
  type ProposalInput,
} from '../services/realEstate.service';
import {
  LEDGER_CATEGORIES,
  LEDGER_KIND_HINTS,
  LEDGER_KIND_LABELS,
  parseLedgerForm,
  parseMoney,
  STAGE_LABELS,
  type LedgerForm,
} from '../utils/realEstateView';

interface FormShellProps {
  title: string;
  subtitle?: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}

/** A casca de um formulário em modal: envia, mostra o erro e fecha quando dá certo. */
function FormShell({ title, subtitle, submitLabel, onClose, onSubmit, children }: FormShellProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir.');
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="real-estate-form" disabled={busy}>
            {busy ? 'Enviando…' : submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="real-estate-form"
        onSubmit={(event) => void submit(event)}
        className="flex flex-col gap-4"
      >
        {children}
        {error ? (
          <p role="alert" className="text-body-md text-destructive">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

/** Pede um texto (motivo, justificativa, anotação) e o entrega a quem chamou. */
export function ReasonDialog({
  title,
  subtitle,
  label,
  hint,
  submitLabel,
  required = true,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle?: string;
  label: string;
  hint?: string;
  submitLabel: string;
  required?: boolean;
  onSubmit: (text: string) => Promise<void>;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  return (
    <FormShell
      title={title}
      subtitle={subtitle}
      submitLabel={submitLabel}
      onClose={onClose}
      onSubmit={async () => {
        if (required && text.trim() === '') throw new Error(`${label}: informe o texto.`);
        await onSubmit(text.trim());
      }}
    >
      <Field label={label} hint={hint}>
        <TextArea value={text} onChange={(event) => setText(event.target.value)} autoFocus />
      </Field>
    </FormShell>
  );
}

const EMPTY_PROPOSAL = {
  cliente: '',
  corretor: '',
  valor: '',
  forma_pagamento: '',
  entrada: '',
  parcelas: '',
  validade: '',
  nota: '',
};

/** Nova proposta: cliente e valor; o resto é opcional. */
export function ProposalDialog({
  propertyId,
  propertyName,
  onDone,
  onClose,
}: {
  propertyId: string;
  propertyName: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(EMPTY_PROPOSAL);
  const set = (key: keyof typeof EMPTY_PROPOSAL) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <FormShell
      title="Nova proposta"
      subtitle={propertyName}
      submitLabel="Registrar proposta"
      onClose={onClose}
      onSubmit={async () => {
        const value = parseMoney(form.valor);
        if (form.cliente.trim() === '') throw new Error('Informe o cliente.');
        if (value === null || Number.isNaN(value) || value <= 0) {
          throw new Error('O valor da proposta tem de ser um número maior que zero.');
        }
        const down = parseMoney(form.entrada);
        const installments = parseMoney(form.parcelas);
        if (
          (down !== null && Number.isNaN(down)) ||
          (installments !== null && Number.isNaN(installments))
        ) {
          throw new Error('Entrada e parcelas têm de ser números.');
        }
        const input: ProposalInput = {
          cliente: form.cliente.trim(),
          corretor: form.corretor.trim() || null,
          valor: value,
          forma_pagamento: form.forma_pagamento.trim() || null,
          entrada: down,
          parcelas: installments,
          validade: form.validade || null,
          nota: form.nota.trim() || null,
        };
        await createProposal(propertyId, input);
        onDone();
      }}
    >
      <Field label="Cliente">
        <TextInput
          value={form.cliente}
          onChange={(e) => set('cliente')(e.target.value)}
          autoFocus
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Valor (R$)">
          <TextInput
            inputMode="decimal"
            value={form.valor}
            onChange={(e) => set('valor')(e.target.value)}
            placeholder="450.000,00"
          />
        </Field>
        <Field label="Corretor">
          <TextInput value={form.corretor} onChange={(e) => set('corretor')(e.target.value)} />
        </Field>
        <Field label="Forma de pagamento">
          <TextInput
            value={form.forma_pagamento}
            onChange={(e) => set('forma_pagamento')(e.target.value)}
          />
        </Field>
        <Field label="Validade" hint="Vencida, a proposta sai da negociação.">
          <DateInput value={form.validade} onChange={(e) => set('validade')(e.target.value)} />
        </Field>
        <Field label="Entrada (R$)">
          <TextInput
            inputMode="decimal"
            value={form.entrada}
            onChange={(e) => set('entrada')(e.target.value)}
          />
        </Field>
        <Field label="Parcelas">
          <TextInput
            inputMode="numeric"
            value={form.parcelas}
            onChange={(e) => set('parcelas')(e.target.value)}
          />
        </Field>
      </div>
      <Field label="Nota">
        <TextArea value={form.nota} onChange={(e) => set('nota')(e.target.value)} />
      </Field>
    </FormShell>
  );
}

/**
 * Pedir o registro da venda. O que não se sabe (data, preço, comprador) fica em branco: nada é
 * inventado. Outra pessoa aprova em Atividades › Aprovações.
 */
export function SaleDialog({
  propertyId,
  propertyName,
  proposals,
  onDone,
  onClose,
}: {
  propertyId: string;
  propertyName: string;
  proposals: Proposal[];
  onDone: () => void;
  onClose: () => void;
}) {
  const eligible = proposals.filter(
    (p) => p.etapa === 'aprovada' || p.etapa === 'contrato_assinado'
  );
  const [proposalId, setProposalId] = useState(eligible[0]?.id ?? '');
  const [date, setDate] = useState('');
  const [price, setPrice] = useState('');
  const [buyer, setBuyer] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');

  return (
    <FormShell
      title="Registrar a venda"
      subtitle={`${propertyName} · passa pelo segundo olho`}
      submitLabel="Pedir aprovação"
      onClose={onClose}
      onSubmit={async () => {
        const parsedPrice = parseMoney(price);
        if (parsedPrice !== null && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
          throw new Error('O preço tem de ser um número.');
        }
        if (reason.trim() === '') throw new Error('Diga o motivo do pedido.');
        await requestSale(propertyId, {
          proposta_id: proposalId || null,
          data: date || null,
          preco: parsedPrice,
          comprador: buyer.trim() || null,
          nota: note.trim() || null,
          motivo: reason.trim(),
        });
        onDone();
      }}
    >
      <Field label="Proposta" hint="Sem proposta, é uma venda antiga: registre só o que se sabe.">
        <Select value={proposalId} onChange={(e) => setProposalId(e.target.value)}>
          <option value="">Sem proposta (venda antiga)</option>
          {eligible.map((p) => (
            <option key={p.id} value={p.id}>
              {p.cliente} · {STAGE_LABELS[p.etapa]}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Data da venda" hint="Em branco, se não se sabe.">
          <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Preço (R$)" hint="Em branco usa o da proposta, se houver.">
          <TextInput inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </Field>
      </div>
      <Field label="Comprador">
        <TextInput value={buyer} onChange={(e) => setBuyer(e.target.value)} />
      </Field>
      <Field label="Nota">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field label="Motivo do pedido" hint="Aparece para quem vai aprovar.">
        <TextArea value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </FormShell>
  );
}

const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/**
 * Lançar uma despesa, um custo ou uma receita realizados. Vale na hora: é o registro do que já
 * aconteceu. Errou, estorna e lança de novo; nada se edita nem se apaga.
 */
export function LedgerDialog({
  propertyId,
  propertyName,
  onDone,
  onClose,
}: {
  propertyId: string;
  propertyName: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<LedgerForm>(() => ({
    tipo: 'despesa',
    categoria: '',
    descricao: '',
    valor: '',
    data: todayInSaoPaulo(),
    nota: '',
  }));
  const set = <K extends keyof LedgerForm>(key: K, value: LedgerForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <FormShell
      title="Lançar despesa, custo ou receita"
      subtitle={propertyName}
      submitLabel="Lançar"
      onClose={onClose}
      onSubmit={async () => {
        const parsed = parseLedgerForm(form, todayInSaoPaulo());
        if (!parsed.ok) throw new Error(parsed.message);
        await addLedgerEntry(propertyId, parsed.value);
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Tipo" hint={LEDGER_KIND_HINTS[form.tipo]}>
          <Select
            value={form.tipo}
            onChange={(event) => {
              const kind = LEDGER_KINDS.find((item) => item === event.target.value);
              if (kind) set('tipo', kind);
            }}
          >
            {LEDGER_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {LEDGER_KIND_LABELS[kind]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Data" hint="Quando foi pago ou recebido.">
          <DateInput value={form.data} onChange={(event) => set('data', event.target.value)} />
        </Field>
      </div>
      <Field label="Descrição">
        <TextInput
          value={form.descricao}
          onChange={(event) => set('descricao', event.target.value)}
          autoFocus
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Valor (R$)" hint="Sempre positivo: o tipo diz se entra ou sai.">
          <TextInput
            inputMode="decimal"
            value={form.valor}
            onChange={(event) => set('valor', event.target.value)}
            placeholder="1.250,00"
          />
        </Field>
        <Field label="Categoria" hint="Opcional; agrupa o gasto.">
          <TextInput
            list="real-estate-ledger-categories"
            value={form.categoria}
            onChange={(event) => set('categoria', event.target.value)}
          />
          <datalist id="real-estate-ledger-categories">
            {LEDGER_CATEGORIES.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field label="Nota">
        <TextArea value={form.nota} onChange={(event) => set('nota', event.target.value)} />
      </Field>
    </FormShell>
  );
}
