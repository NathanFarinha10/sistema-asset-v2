'use client';

import { Plus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { boletaSignal } from '@/shared/lib/boletaSignal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { boletaFormSchema, type InstrumentOption } from '../schemas/movements.schemas';
import {
  listClassOptions,
  postBoleta,
  requestOpinionForBoleta,
  searchInstruments,
} from '../services/movements.service';
import { addWeekdays, BOLETA_KINDS, DOCUMENT_KINDS, parseDecimalInput } from '../utils/boletaInput';

const STEPS = ['Operação', 'Documento', 'Conferir'];
const loadClasses = () => listClassOptions();

type Kind = (typeof BOLETA_KINDS)[number]['id'];
type DocumentKind = (typeof DOCUMENT_KINDS)[number]['id'];

interface Draft {
  classId: string;
  kind: Kind;
  tradeDate: string;
  settlementDate: string;
  instrument: PickerOption | null;
  quantity: string;
  price: string;
  costs: string;
  documentKind: DocumentKind;
  documentNumber: string;
  note: string;
  askOpinion: boolean;
  opinionNote: string;
}

const emptyDraft = (today: string): Draft => ({
  classId: '',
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
  askOpinion: false,
  opinionNote: '',
});

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível registrar a boleta.';

const searchAssets = async (term: string): Promise<PickerOption[]> =>
  (await searchInstruments(term)).map((item: InstrumentOption) => ({
    id: item.id,
    label: item.nome,
    detail:
      item.identificadores
        .filter((i) => i.tipo !== 'rotulo_fonte')
        .map((i) => i.valor)
        .join(' · ') || item.categoria,
  }));

const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

/**
 * Fluxo "Registrar boleta" (arquitetura de páginas › Fluxos guiados): a operação e o documento de
 * onde ela veio. A boleta não move carteira nem caixa: fica registrada até a carteira do XML
 * mostrar a operação, e então o analista a confirma ao subir a carteira.
 */
export function BoletaFlow({
  open,
  onClose,
  canRequestOpinion = false,
}: {
  open: boolean;
  onClose: () => void;
  /** Pedir o parecer do gestor junto com o registro (`solicitar_parecer_gestor`). */
  canRequestOpinion?: boolean;
}) {
  const today = todayInSaoPaulo();
  const classes = useRemote(open ? 'classes' : null, loadClasses);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(today));
  const [state, setState] = useState<
    | { status: 'editing'; error: string | null }
    | { status: 'sending' }
    | { status: 'done'; opinionError: string | null; opinionAsked: boolean }
  >({ status: 'editing', error: null });

  if (!open) return null;

  const reset = () => {
    setStep(0);
    setDraft(emptyDraft(today));
    setState({ status: 'editing', error: null });
  };
  const close = () => {
    reset();
    onClose();
  };
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const classId = draft.classId;
  const classOptions = classes?.status === 'ready' ? classes.data : [];
  const chosenClass = classOptions.find((item) => item.classe_id === classId);

  const form = {
    classe_id: classId,
    tipo: draft.kind,
    data_operacao: draft.tradeDate,
    data_liquidacao: draft.settlementDate || null,
    instrumento_id: draft.instrument?.id ?? '',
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
  const net = draft.kind === 'compra' ? gross + form.custos : gross - form.custos;

  const confirm = async () => {
    if (!parsed.success) return;
    setState({ status: 'sending' });
    try {
      const boletaId = await postBoleta(parsed.data);
      boletaSignal.notify();
      // A boleta já está registrada: se o pedido do parecer falhar, a pessoa vê o aviso e a boleta
      // segue valendo (o pedido se refaz pelo quadro de Boletas).
      let opinionError: string | null = null;
      if (canRequestOpinion && draft.askOpinion) {
        try {
          await requestOpinionForBoleta(boletaId, draft.opinionNote.trim() || null);
        } catch (error) {
          opinionError = message(error);
        }
      }
      setState({
        status: 'done',
        opinionError,
        opinionAsked: canRequestOpinion && draft.askOpinion,
      });
    } catch (error) {
      setState({ status: 'editing', error: message(error) });
    }
  };

  let body: React.ReactNode;
  let footer: React.ReactNode;

  if (state.status === 'done') {
    body = (
      <p role="status" className="text-body-md text-ink">
        Boleta registrada, valor líquido {formatCurrency(net)}. Ela fica aguardando: ao subir a
        carteira do dia em que a operação aparecer, a Nova Carteira a oferece para conferir.
        {state.opinionAsked && !state.opinionError ? ' O parecer do gestor foi pedido.' : ''}
      </p>
    );
    if (state.opinionError) {
      body = (
        <div className="flex flex-col gap-3">
          {body}
          <p role="alert" className="text-body-md text-destructive">
            {state.opinionError}
          </p>
        </div>
      );
    }
    footer = (
      <>
        <Button variant="ghost" onClick={reset}>
          Registrar outra
        </Button>
        <Button variant="primary" onClick={close}>
          Concluir
        </Button>
      </>
    );
  } else if (step === 0) {
    body = (
      <div className="flex flex-col gap-4">
        <Field label="Fundo e subclasse">
          {classes?.status === 'error' ? (
            <p role="alert" className="text-body-md text-destructive">
              {classes.message}
            </p>
          ) : (
            <Select
              value={draft.classId}
              onChange={(event) => set({ classId: event.target.value })}
            >
              <option value="">Escolha…</option>
              {classOptions.map((item) => (
                <option key={item.classe_id} value={item.classe_id}>
                  {item.fundo_nome}
                  {item.classe_nome ? ` · ${item.classe_nome}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Tipo">
          <Select
            value={draft.kind}
            onChange={(event) => set({ kind: event.target.value as Kind })}
          >
            {BOLETA_KINDS.map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ativo">
          <SearchPicker
            label="Buscar ativo"
            placeholder="Ticker, ISIN, código CETIP ou nome"
            value={draft.instrument}
            onChange={(instrument) => set({ instrument })}
            search={searchAssets}
            emptyMessage="Nenhum ativo do cadastro com esse termo."
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data da operação">
            <DateInput
              value={draft.tradeDate}
              max={today}
              onChange={(event) =>
                set({
                  tradeDate: event.target.value,
                  settlementDate: event.target.value
                    ? addWeekdays(event.target.value, 2)
                    : draft.settlementDate,
                })
              }
            />
          </Field>
          <Field label="Data de liquidação" hint="Na bolsa, D+2.">
            <DateInput
              value={draft.settlementDate}
              onChange={(event) => set({ settlementDate: event.target.value })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Quantidade">
            <TextInput
              inputMode="decimal"
              value={draft.quantity}
              onChange={(event) => set({ quantity: event.target.value })}
            />
          </Field>
          <Field label="Preço">
            <TextInput
              inputMode="decimal"
              value={draft.price}
              onChange={(event) => set({ price: event.target.value })}
            />
          </Field>
          <Field label="Custos" hint="Corretagem e taxas">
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
          De onde veio a operação. O documento fica ligado à boleta, para conferir depois.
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
        {canRequestOpinion ? (
          <div className="flex flex-col gap-3 rounded-lg border border-hairline p-3">
            <label className="flex items-start gap-2 text-body-md text-ink">
              <input
                type="checkbox"
                className="mt-1"
                checked={draft.askOpinion}
                onChange={(event) => set({ askOpinion: event.target.checked })}
              />
              <span>
                Solicitar parecer do gestor
                <span className="block text-caption text-ink-mute">
                  O gestor escreve e assina o parecer sobre esta boleta; ele fica em Comitê e
                  Pareceres.
                </span>
              </span>
            </label>
            {draft.askOpinion ? (
              <Field label="O que o gestor deve avaliar">
                <TextArea
                  rows={3}
                  maxLength={1000}
                  value={draft.opinionNote}
                  onChange={(event) => set({ opinionNote: event.target.value })}
                />
              </Field>
            ) : null}
          </div>
        ) : null}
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
    body = (
      <div className="flex flex-col gap-6">
        <PanelSection title="A operação">
          <FactList
            items={[
              [
                'Fundo',
                chosenClass
                  ? `${chosenClass.fundo_nome}${chosenClass.classe_nome ? ` · ${chosenClass.classe_nome}` : ''}`
                  : '—',
              ],
              ['Tipo', BOLETA_KINDS.find((k) => k.id === draft.kind)?.label ?? draft.kind],
              ['Ativo', draft.instrument?.label ?? '—'],
              [
                'Operação',
                <span key="o" className="tnum">
                  {formatDate(draft.tradeDate)}
                </span>,
              ],
              [
                'Liquidação',
                <span key="l" className="tnum">
                  {draft.settlementDate ? formatDate(draft.settlementDate) : '—'}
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
        <p className="text-body-md text-ink-secondary">
          A boleta não muda a carteira nem o caixa: ela fica registrada até a carteira do XML
          mostrar a operação.
        </p>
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
          {state.status === 'sending' ? 'Registrando…' : 'Registrar boleta'}
        </Button>
      </>
    );
  }

  return (
    <SidePanel
      title="Registrar boleta"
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

/** A ação primária da página de Boletas: abre o fluxo "Registrar boleta". */
export function RegisterBoletaButton({
  canRequestOpinion = false,
}: {
  canRequestOpinion?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="primary"
        icon={<Plus size={16} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        Registrar boleta
      </Button>
      <BoletaFlow
        open={open}
        onClose={() => setOpen(false)}
        canRequestOpinion={canRequestOpinion}
      />
    </>
  );
}
