'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  boletaFormSchema,
  type BoletaResult,
  type InstrumentOption,
  type OpenBook,
} from '../schemas/ledger.schemas';
import { postBoleta, searchInstruments } from '../services/ledger.service';
import { BOLETA_KINDS, DOCUMENT_KINDS } from '../types/ledger.types';
import { addWeekdays, parseDecimalInput } from '../utils/ledgerQuery';

const STEPS = ['Operação', 'Documento', 'Conferir'];

type Kind = (typeof BOLETA_KINDS)[number]['id'];
type DocumentKind = (typeof DOCUMENT_KINDS)[number]['id'];

interface Draft {
  kind: Kind;
  tradeDate: string;
  settlementDate: string;
  instrument: InstrumentOption | null;
  quantity: string;
  price: string;
  costs: string;
  documentKind: DocumentKind;
  documentNumber: string;
  note: string;
}

const emptyDraft = (today: string): Draft => ({
  kind: 'compra',
  tradeDate: today,
  settlementDate: addWeekdays(today, 2),
  instrument: null,
  quantity: '',
  price: '',
  costs: '0',
  documentKind: 'nota_de_corretagem',
  documentNumber: '',
  note: '',
});

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível lançar a boleta.';

function InstrumentPicker({
  value,
  onChange,
}: {
  value: InstrumentOption | null;
  onChange: (value: InstrumentOption | null) => void;
}) {
  const [term, setTerm] = useState('');
  const [state, setState] = useState<
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'done'; items: InstrumentOption[] }
    | { status: 'error'; message: string }
  >({ status: 'idle' });

  if (value) {
    const code = value.identificadores.find((i) => i.tipo !== 'rotulo_fonte');
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-hairline px-3 py-2">
        <span className="flex flex-col">
          <span className="text-body-md text-ink">{value.nome}</span>
          {code ? <span className="tnum text-caption text-ink-mute">{code.valor}</span> : null}
        </span>
        <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
          Trocar
        </Button>
      </div>
    );
  }

  const search = async () => {
    if (term.trim().length < 2) return;
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', items: await searchInstruments(term.trim()) });
    } catch (error) {
      setState({ status: 'error', message: message(error) });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <TextInput
          aria-label="Buscar ativo"
          placeholder="Ticker, ISIN, código CETIP ou nome"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void search();
            }
          }}
        />
        <Button
          variant="secondary"
          onClick={() => void search()}
          disabled={state.status === 'loading'}
        >
          Buscar
        </Button>
      </div>
      {state.status === 'error' ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.message}
        </p>
      ) : null}
      {state.status === 'done' ? (
        state.items.length === 0 ? (
          <p className="text-body-md text-ink-mute">Nenhum ativo do cadastro com esse termo.</p>
        ) : (
          <ul className="flex max-h-56 flex-col overflow-y-auto rounded-lg border border-hairline">
            {state.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="flex w-full cursor-pointer flex-col px-3 py-2 text-left hover:bg-primary-subdued"
                  onClick={() => onChange(item)}
                >
                  <span className="text-body-md text-ink">{item.nome}</span>
                  <span className="tnum text-caption text-ink-mute">
                    {item.identificadores
                      .filter((i) => i.tipo !== 'rotulo_fonte')
                      .map((i) => i.valor)
                      .join(' · ') || item.categoria}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}

export interface BoletaFlowProps {
  open: boolean;
  book: OpenBook | null;
  today: string;
  onClose: () => void;
  onPosted: () => void;
}

/**
 * Fluxo "Lançar" (arquitetura de páginas › Fluxos guiados): a operação, o documento de onde
 * ela veio e a conferência do efeito no livro antes de gravar. A quantidade muda na data da
 * operação; o caixa, na liquidação.
 */
export function BoletaFlow({ open, book, today, onClose, onPosted }: BoletaFlowProps) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(today));
  const [state, setState] = useState<
    | { status: 'editing'; error: string | null }
    | { status: 'sending' }
    | { status: 'done'; result: BoletaResult }
  >({ status: 'editing', error: null });

  if (!open || !book) return null;

  const close = () => {
    setStep(0);
    setDraft(emptyDraft(today));
    setState({ status: 'editing', error: null });
    onClose();
  };
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const isTrade = draft.kind === 'compra' || draft.kind === 'venda';

  const form = {
    tipo: draft.kind,
    data_operacao: draft.tradeDate,
    data_liquidacao: draft.settlementDate,
    instrumento_id: isTrade ? (draft.instrument?.id ?? null) : null,
    quantidade: parseDecimalInput(draft.quantity),
    preco: parseDecimalInput(draft.price),
    custos: draft.costs.trim() ? parseDecimalInput(draft.costs) : 0,
    documento: {
      tipo: draft.documentKind,
      numero: draft.documentNumber.trim() || null,
      observacao: draft.note.trim() || null,
    },
  };
  const parsed = boletaFormSchema.safeParse(form);
  const firstError = parsed.success ? null : parsed.error.issues[0]?.message;
  const gross = Number.isFinite(form.quantidade * form.preco) ? form.quantidade * form.preco : 0;
  const net =
    draft.kind === 'compra'
      ? gross + form.custos
      : draft.kind === 'venda'
        ? gross - form.custos
        : gross;
  const sameDay = draft.settlementDate === draft.tradeDate;

  const confirm = async () => {
    if (!parsed.success) return;
    setState({ status: 'sending' });
    try {
      const result = await postBoleta(book.classe_id, parsed.data);
      setState({ status: 'done', result });
      onPosted();
    } catch (error) {
      setState({ status: 'editing', error: message(error) });
    }
  };

  let body: React.ReactNode;
  let footer: React.ReactNode;

  if (state.status === 'done') {
    body = (
      <p role="status" className="text-body-md text-ink">
        Boleta lançada: {formatNumber(state.result.lancamentos.length)} lançamento(s) no livro de{' '}
        {book.fundo_nome}, valor líquido {formatCurrency(state.result.valor_liquido)}.
      </p>
    );
    footer = (
      <>
        <Button
          variant="ghost"
          onClick={() => {
            setStep(0);
            setDraft(emptyDraft(today));
            setState({ status: 'editing', error: null });
          }}
        >
          Lançar outra
        </Button>
        <Button variant="primary" onClick={close}>
          Concluir
        </Button>
      </>
    );
  } else if (step === 0) {
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          Livro de <span className="text-ink">{book.fundo_nome}</span>, aberto em{' '}
          <span className="tnum">{formatDate(book.corte)}</span>. Só entram operações depois do
          corte.
        </p>
        <Field label="Tipo">
          <Select
            value={draft.kind}
            onChange={(event) => {
              const kind = event.target.value as Kind;
              set({
                kind,
                settlementDate:
                  kind === 'compra' || kind === 'venda'
                    ? addWeekdays(draft.tradeDate, 2)
                    : draft.tradeDate,
                documentKind:
                  kind === 'compra' || kind === 'venda' ? 'nota_de_corretagem' : 'extrato',
              });
            }}
          >
            {BOLETA_KINDS.map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </Select>
        </Field>
        {isTrade ? (
          <Field label="Ativo">
            <InstrumentPicker
              value={draft.instrument}
              onChange={(instrument) => set({ instrument })}
            />
          </Field>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data da operação">
            <DateInput
              value={draft.tradeDate}
              max={today}
              onChange={(event) => set({ tradeDate: event.target.value })}
            />
          </Field>
          <Field label="Data de liquidação" hint={isTrade ? 'Na bolsa, D+2.' : undefined}>
            <DateInput
              value={draft.settlementDate}
              onChange={(event) => set({ settlementDate: event.target.value })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label={isTrade ? 'Quantidade' : 'Cotas'}>
            <TextInput
              inputMode="decimal"
              value={draft.quantity}
              onChange={(event) => set({ quantity: event.target.value })}
            />
          </Field>
          <Field label={isTrade ? 'Preço' : 'Valor da cota'}>
            <TextInput
              inputMode="decimal"
              value={draft.price}
              onChange={(event) => set({ price: event.target.value })}
            />
          </Field>
          <Field label="Custos" hint={isTrade ? 'Corretagem e taxas' : undefined}>
            <TextInput
              inputMode="decimal"
              value={draft.costs}
              onChange={(event) => set({ costs: event.target.value })}
            />
          </Field>
        </div>
      </div>
    );
    footer = (
      <Button variant="primary" onClick={() => setStep(1)}>
        Continuar
      </Button>
    );
  } else if (step === 1) {
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          De onde veio a operação. O documento fica ligado aos lançamentos, para conferir depois.
        </p>
        <Field label="Documento">
          <Select
            value={draft.documentKind}
            onChange={(event) => set({ documentKind: event.target.value as DocumentKind })}
          >
            {DOCUMENT_KINDS.map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Número">
          <TextInput
            value={draft.documentNumber}
            onChange={(event) => set({ documentNumber: event.target.value })}
          />
        </Field>
        <Field label="Observação">
          <TextArea
            rows={3}
            value={draft.note}
            onChange={(event) => set({ note: event.target.value })}
          />
        </Field>
      </div>
    );
    footer = (
      <>
        <Button variant="ghost" onClick={() => setStep(0)}>
          Voltar
        </Button>
        <Button variant="primary" onClick={() => setStep(2)}>
          Conferir
        </Button>
      </>
    );
  } else {
    const signedQuantity = draft.kind === 'venda' || draft.kind === 'resgate' ? '−' : '+';
    body = (
      <div className="flex flex-col gap-6">
        <PanelSection title="A operação">
          <FactList
            items={[
              ['Tipo', BOLETA_KINDS.find((k) => k.id === draft.kind)?.label ?? draft.kind],
              ['Ativo', isTrade ? (draft.instrument?.nome ?? '—') : 'Cotas do fundo'],
              [
                'Operação',
                <span key="o" className="tnum">
                  {formatDate(draft.tradeDate)}
                </span>,
              ],
              [
                'Liquidação',
                <span key="l" className="tnum">
                  {formatDate(draft.settlementDate)}
                </span>,
              ],
              [
                'Quantidade',
                <span key="q" className="tnum">
                  {formatNumber(form.quantidade, 6)}
                </span>,
              ],
              [
                'Preço',
                <span key="p" className="tnum">
                  {formatNumber(form.preco, 8)}
                </span>,
              ],
              [
                'Valor bruto',
                <span key="b" className="tnum">
                  {formatCurrency(gross)}
                </span>,
              ],
              [
                'Valor líquido',
                <span key="n" className="tnum">
                  {formatCurrency(net)}
                </span>,
              ],
              [
                'Documento',
                [
                  DOCUMENT_KINDS.find((d) => d.id === draft.documentKind)?.label,
                  draft.documentNumber,
                ]
                  .filter(Boolean)
                  .join(' nº '),
              ],
            ]}
          />
        </PanelSection>
        <PanelSection title="O efeito no livro">
          <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
            <li>
              Em <span className="tnum">{formatDate(draft.tradeDate)}</span>: {signedQuantity}
              {formatNumber(form.quantidade, 6)} {isTrade ? 'do ativo' : 'cotas do fundo'}
              {sameDay
                ? ', com o caixa no mesmo dia.'
                : draft.kind === 'compra'
                  ? ', e o valor fica a pagar.'
                  : draft.kind === 'venda'
                    ? ', e o valor fica a receber.'
                    : '.'}
            </li>
            {!sameDay && draft.kind !== 'aplicacao' ? (
              <li>
                Em <span className="tnum">{formatDate(draft.settlementDate)}</span>: o caixa{' '}
                {draft.kind === 'venda' ? 'recebe' : 'paga'} {formatCurrency(net)}.
              </li>
            ) : null}
          </ul>
        </PanelSection>
        {firstError ? (
          <p role="alert" className="text-body-md text-destructive">
            {firstError}
          </p>
        ) : null}
        {state.status === 'editing' && state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    );
    footer = (
      <>
        <Button variant="ghost" disabled={state.status === 'sending'} onClick={() => setStep(1)}>
          Voltar
        </Button>
        <Button
          variant="primary"
          disabled={!parsed.success || state.status === 'sending'}
          onClick={() => void confirm()}
        >
          {state.status === 'sending' ? 'Lançando…' : 'Lançar no livro'}
        </Button>
      </>
    );
  }

  return (
    <SidePanel
      title="Lançar boleta"
      open
      onClose={close}
      steps={STEPS}
      currentStep={state.status === 'done' ? 2 : step}
      footer={<div className="flex justify-end gap-2">{footer}</div>}
    >
      {body}
    </SidePanel>
  );
}
