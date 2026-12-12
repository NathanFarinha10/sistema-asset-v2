'use client';

import { useState } from 'react';

import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';

import {
  DEBT_SITUATIONS,
  LAWSUIT_KINDS,
  LAWSUIT_ROLES,
  LAWSUIT_STATUSES,
  MANUAL_STATES,
  NOTE_KINDS,
  PERIODICITIES,
  type Finance,
} from '../schemas/realEstate.schemas';
import {
  addDebt,
  addInstallment,
  addLawsuit,
  addNote,
  addRecurringExpense,
  endLease,
  registerLease,
  savePremises,
  setPropertyStatus,
} from '../services/realEstate.service';
import {
  DEBT_SITUATION_LABELS,
  LAWSUIT_KIND_LABELS,
  LAWSUIT_ROLE_LABELS,
  LAWSUIT_STATUS_LABELS,
  NOTE_KIND_LABELS,
  parseMoney,
  parsePremisesForm,
  PERIODICITY_LABELS,
  RECURRING_SUGGESTIONS,
  STATE_LABELS,
} from '../utils/realEstateView';

import { FormShell } from './PropertyDialogs';

const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

const positive = (text: string, label: string): number => {
  const value = parseMoney(text);
  if (value === null || Number.isNaN(value) || !(value > 0)) {
    throw new Error(`${label}: informe um número maior que zero.`);
  }
  return value;
};

interface DialogProps {
  propertyId: string;
  propertyName: string;
  onDone: () => void;
  onClose: () => void;
}

/**
 * Alterar o status à mão: o escolhido vale por cima dos fatos e da carteira, com a justificativa,
 * até ser desfeito (Voltar ao automático). Não apaga a locação, a venda nem as propostas.
 */
export function StatusDialog({
  propertyId,
  propertyName,
  current,
  onDone,
  onClose,
}: DialogProps & { current: string }) {
  const options = MANUAL_STATES.filter((item) => item !== current);
  const [state, setState] = useState<(typeof MANUAL_STATES)[number]>(options[0] ?? 'disponivel');
  const [reason, setReason] = useState('');
  return (
    <FormShell
      title="Alterar o status"
      subtitle={propertyName}
      submitLabel="Alterar"
      onClose={onClose}
      onSubmit={async () => {
        if (reason.trim() === '') throw new Error('Justificativa: diga por que o status muda.');
        await setPropertyStatus(propertyId, state, reason.trim());
        onDone();
      }}
    >
      <Field label="Novo status">
        <Select
          value={state}
          onChange={(e) => {
            const next = MANUAL_STATES.find((item) => item === e.target.value);
            if (next) setState(next);
          }}
        >
          {options.map((item) => (
            <option key={item} value={item}>
              {STATE_LABELS[item]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Justificativa">
        <TextArea value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
      </Field>
    </FormShell>
  );
}

/** Registrar a locação: o imóvel passa a alugado a partir do início. */
export function LeaseDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [start, setStart] = useState(todayInSaoPaulo());
  const [tenant, setTenant] = useState('');
  const [rent, setRent] = useState('');
  const [end, setEnd] = useState('');
  const [note, setNote] = useState('');
  return (
    <FormShell
      title="Registrar a locação"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        const parsedRent = parseMoney(rent);
        if (parsedRent !== null && (Number.isNaN(parsedRent) || parsedRent < 0)) {
          throw new Error('O aluguel tem de ser um número, sem negativo.');
        }
        await registerLease(propertyId, {
          inicio: start,
          inquilino: tenant.trim() || null,
          aluguel: parsedRent,
          fim_previsto: end || null,
          nota: note.trim() || null,
        });
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Início">
          <DateInput value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Fim previsto">
          <DateInput value={end} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Field label="Inquilino">
          <TextInput value={tenant} onChange={(e) => setTenant(e.target.value)} autoFocus />
        </Field>
        <Field label="Aluguel mensal (R$)">
          <TextInput inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value)} />
        </Field>
      </div>
      <Field label="Nota">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

/** Encerrar a locação em vigor: o imóvel volta ao que a carteira e as propostas contam. */
export function EndLeaseDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [date, setDate] = useState(todayInSaoPaulo());
  const [note, setNote] = useState('');
  return (
    <FormShell
      title="Encerrar a locação"
      subtitle={propertyName}
      submitLabel="Encerrar"
      onClose={onClose}
      onSubmit={async () => {
        await endLease(propertyId, { data: date, nota: note.trim() || null });
        onDone();
      }}
    >
      <Field label="Data do fim">
        <DateInput value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Nota">
        <TextArea value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

const PREMISE_FIELDS: { key: string; label: string; kind: 'money' | 'pct' | 'date' }[] = [
  { key: 'data_aquisicao', label: 'Data de aquisição', kind: 'date' },
  { key: 'valor_aquisicao', label: 'Valor de aquisição (R$)', kind: 'money' },
  { key: 'valor_contabil', label: 'Valor contábil (R$)', kind: 'money' },
  { key: 'valor_mercado', label: 'Valor de mercado (R$)', kind: 'money' },
  { key: 'preco_pedido', label: 'Preço pedido (R$)', kind: 'money' },
  { key: 'comissao_pct', label: 'Comissão (%)', kind: 'pct' },
  { key: 'valor_liquido_fundo', label: 'Líquido do fundo (R$)', kind: 'money' },
  { key: 'data_estoque', label: 'Entrada em estoque', kind: 'date' },
  { key: 'data_desligamento', label: 'Desligamento', kind: 'date' },
];

/**
 * As premissas: só o que se preenche vale; o campo em branco não apaga o que já estava. Para
 * desfazer um valor, estorna-se o fato na linha do tempo.
 */
export function PremisesDialog({
  propertyId,
  propertyName,
  current,
  onDone,
  onClose,
}: DialogProps & { current: Finance['premissas'] }) {
  const [form, setForm] = useState<Record<string, string>>({
    retomado: current.retomado ? 'sim' : '',
  });
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const known = (key: string) => {
    const value = current[key as keyof Finance['premissas']];
    return value === null || typeof value === 'boolean' ? null : String(value);
  };
  return (
    <FormShell
      title="Premissas financeiras"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        const parsed = parsePremisesForm(
          { ...form, retomado: form.retomado === 'sim' && !current.retomado ? 'sim' : '' },
          todayInSaoPaulo()
        );
        if (!parsed.ok) throw new Error(parsed.message);
        await savePremises(propertyId, parsed.value);
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        {PREMISE_FIELDS.map((field) => (
          <Field key={field.key} label={field.label}>
            {field.kind === 'date' ? (
              <DateInput
                value={form[field.key] ?? ''}
                onChange={(e) => set(field.key, e.target.value)}
              />
            ) : (
              <TextInput
                inputMode="decimal"
                value={form[field.key] ?? ''}
                onChange={(e) => set(field.key, e.target.value)}
                placeholder={known(field.key) ?? ''}
              />
            )}
          </Field>
        ))}
      </div>
      <Field label="Retomado (distrato)">
        <Select value={form.retomado ?? ''} onChange={(e) => set('retomado', e.target.value)}>
          <option value="">Não</option>
          <option value="sim">Sim</option>
        </Select>
      </Field>
    </FormShell>
  );
}

/** Despesa que se repete; só a que o fundo paga entra no carrego mensal. */
export function RecurringDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [periodicity, setPeriodicity] = useState<(typeof PERIODICITIES)[number]>('mensal');
  const [paidByFund, setPaidByFund] = useState(true);
  return (
    <FormShell
      title="Despesa recorrente"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        if (description.trim() === '') throw new Error('Descreva a despesa.');
        await addRecurringExpense(propertyId, {
          descricao: description.trim(),
          valor: positive(amount, 'Valor'),
          periodicidade: periodicity,
          pago_pelo_fundo: paidByFund,
        });
        onDone();
      }}
    >
      <Field label="Descrição">
        <TextInput
          list="real-estate-recurring"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          autoFocus
        />
        <datalist id="real-estate-recurring">
          {RECURRING_SUGGESTIONS.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Valor (R$)">
          <TextInput
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Periodicidade">
          <Select
            value={periodicity}
            onChange={(e) => {
              const next = PERIODICITIES.find((item) => item === e.target.value);
              if (next) setPeriodicity(next);
            }}
          >
            {PERIODICITIES.map((item) => (
              <option key={item} value={item}>
                {PERIODICITY_LABELS[item]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Quem paga">
        <Select
          value={paidByFund ? 'fundo' : 'outro'}
          onChange={(e) => setPaidByFund(e.target.value === 'fundo')}
        >
          <option value="fundo">Fundo</option>
          <option value="outro">Inquilino ou comprador</option>
        </Select>
      </Field>
    </FormShell>
  );
}

/** Débito que pesa sobre o imóvel. */
export function DebtDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [situation, setSituation] = useState<(typeof DEBT_SITUATIONS)[number]>('em_aberto');
  const [due, setDue] = useState('');
  return (
    <FormShell
      title="Registrar débito"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        if (description.trim() === '') throw new Error('Descreva o débito.');
        await addDebt(propertyId, {
          descricao: description.trim(),
          valor: positive(amount, 'Valor'),
          situacao: situation,
          vencimento: due || null,
        });
        onDone();
      }}
    >
      <Field label="Descrição">
        <TextInput value={description} onChange={(e) => setDescription(e.target.value)} autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Valor (R$)">
          <TextInput
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Situação">
          <Select
            value={situation}
            onChange={(e) => {
              const next = DEBT_SITUATIONS.find((item) => item === e.target.value);
              if (next) setSituation(next);
            }}
          >
            {DEBT_SITUATIONS.map((item) => (
              <option key={item} value={item}>
                {DEBT_SITUATION_LABELS[item]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Vencimento">
          <DateInput value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
    </FormShell>
  );
}

/**
 * Parcelas do fluxo de recebimento (financiamento, entrada parcelada): uma ou várias de mesmo valor,
 * de uma vez só. A primeira vence na data informada e as demais seguem pela periodicidade.
 */
export function InstallmentDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [due, setDue] = useState('');
  const [amount, setAmount] = useState('');
  const [count, setCount] = useState('1');
  const [periodicity, setPeriodicity] = useState<(typeof PERIODICITIES)[number]>('mensal');
  const [description, setDescription] = useState('');
  return (
    <FormShell
      title="Parcelas a receber"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        if (due === '') throw new Error('Informe o vencimento da primeira parcela.');
        const quantity = Number(count.trim());
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 600) {
          throw new Error('Quantidade de parcelas: informe um inteiro de 1 a 600.');
        }
        await addInstallment(propertyId, {
          vencimento: due,
          valor: positive(amount, 'Valor da parcela'),
          quantidade: quantity,
          periodicidade: periodicity,
          descricao: description.trim() || null,
        });
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Primeiro vencimento">
          <DateInput value={due} onChange={(e) => setDue(e.target.value)} autoFocus />
        </Field>
        <Field label="Valor de cada parcela (R$)">
          <TextInput
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Quantidade de parcelas">
          <TextInput inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
        </Field>
        <Field label="Periodicidade">
          <Select
            value={periodicity}
            onChange={(e) => {
              const next = PERIODICITIES.find((item) => item === e.target.value);
              if (next) setPeriodicity(next);
            }}
          >
            {PERIODICITIES.map((item) => (
              <option key={item} value={item}>
                {PERIODICITY_LABELS[item]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Descrição">
        <TextInput value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </FormShell>
  );
}

/** Demanda judicial que envolve o imóvel: execução, cobrança, despejo, processo... */
export function LawsuitDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [kind, setKind] = useState<(typeof LAWSUIT_KINDS)[number]>('execucao');
  const [role, setRole] = useState<(typeof LAWSUIT_ROLES)[number]>('autor');
  const [status, setStatus] = useState<(typeof LAWSUIT_STATUSES)[number]>('em_andamento');
  const [description, setDescription] = useState('');
  const [number, setNumber] = useState('');
  const [court, setCourt] = useState('');
  const [claim, setClaim] = useState('');
  const [filed, setFiled] = useState('');
  return (
    <FormShell
      title="Demanda judicial"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        if (description.trim() === '') throw new Error('Descreva a demanda.');
        const parsedClaim = parseMoney(claim);
        if (parsedClaim !== null && (Number.isNaN(parsedClaim) || parsedClaim < 0)) {
          throw new Error('O valor da causa tem de ser um número, sem negativo.');
        }
        await addLawsuit(propertyId, {
          tipo: kind,
          descricao: description.trim(),
          papel: role,
          situacao: status,
          numero: number.trim() || null,
          vara: court.trim() || null,
          valor_da_causa: parsedClaim,
          distribuicao: filed || null,
        });
        onDone();
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Tipo">
          <Select
            value={kind}
            onChange={(e) => {
              const next = LAWSUIT_KINDS.find((item) => item === e.target.value);
              if (next) setKind(next);
            }}
          >
            {LAWSUIT_KINDS.map((item) => (
              <option key={item} value={item}>
                {LAWSUIT_KIND_LABELS[item]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Posição do fundo">
          <Select
            value={role}
            onChange={(e) => {
              const next = LAWSUIT_ROLES.find((item) => item === e.target.value);
              if (next) setRole(next);
            }}
          >
            {LAWSUIT_ROLES.map((item) => (
              <option key={item} value={item}>
                {LAWSUIT_ROLE_LABELS[item]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Descrição">
        <TextInput value={description} onChange={(e) => setDescription(e.target.value)} autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Número do processo">
          <TextInput value={number} onChange={(e) => setNumber(e.target.value)} />
        </Field>
        <Field label="Vara ou tribunal">
          <TextInput value={court} onChange={(e) => setCourt(e.target.value)} />
        </Field>
        <Field label="Valor da causa (R$)">
          <TextInput inputMode="decimal" value={claim} onChange={(e) => setClaim(e.target.value)} />
        </Field>
        <Field label="Distribuição">
          <DateInput value={filed} onChange={(e) => setFiled(e.target.value)} />
        </Field>
      </div>
      <Field label="Situação">
        <Select
          value={status}
          onChange={(e) => {
            const next = LAWSUIT_STATUSES.find((item) => item === e.target.value);
            if (next) setStatus(next);
          }}
        >
          {LAWSUIT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {LAWSUIT_STATUS_LABELS[item]}
            </option>
          ))}
        </Select>
      </Field>
    </FormShell>
  );
}
/** Anotação na linha do tempo, com o tipo (jurídico, obra, comercial…). */
export function NoteDialog({ propertyId, propertyName, onDone, onClose }: DialogProps) {
  const [kind, setKind] = useState<(typeof NOTE_KINDS)[number]>('outro');
  const [text, setText] = useState('');
  return (
    <FormShell
      title="Anotar"
      subtitle={propertyName}
      submitLabel="Registrar"
      onClose={onClose}
      onSubmit={async () => {
        if (text.trim() === '') throw new Error('Anotação: informe o texto.');
        await addNote(propertyId, text.trim(), kind);
        onDone();
      }}
    >
      <Field label="Tipo">
        <Select
          value={kind}
          onChange={(e) => {
            const next = NOTE_KINDS.find((item) => item === e.target.value);
            if (next) setKind(next);
          }}
        >
          {NOTE_KINDS.map((item) => (
            <option key={item} value={item}>
              {NOTE_KIND_LABELS[item]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Anotação">
        <TextArea value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      </Field>
    </FormShell>
  );
}
