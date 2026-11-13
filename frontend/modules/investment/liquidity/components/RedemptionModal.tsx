'use client';

import { useRef, useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { useRemote } from '@/shared/lib/useRemote';

import { REDEMPTION_KINDS, type FundDetailData } from '../schemas/liquidity.schemas';
import {
  createRedemption,
  getClassHolders,
  getSuggestedDates,
} from '../services/liquidity.service';
import {
  buildRedemptionBody,
  initialRedemptionForm,
  kindLabel,
  parseDecimal,
  parseIsoDate,
  toInputNumber,
  type RedemptionForm,
} from '../utils/liquidity';

export interface RedemptionModalProps {
  fund: FundDetailData;
  onClose: () => void;
  /** O resgate foi lançado: a fila recarrega. */
  onDone: () => void;
}

interface DatesHint {
  status: 'idle' | 'loading' | 'suggested' | 'missing' | 'error';
  detail: string;
}

const DATES_HINT: Record<DatesHint['status'], string> = {
  idle: 'Informe a data do pedido para sugerir as datas pelo regulamento.',
  loading: 'Buscando as datas pelo regulamento…',
  suggested: 'Sugerido pelo regulamento; ajuste se preciso.',
  missing: 'O cadastro do fundo não tem os prazos; digite as datas.',
  error: 'Não foi possível sugerir as datas; digite-as.',
};

const loadHolders = (classId: string) => getClassHolders(classId);

/** Lança um resgate previsto ou uma entrada do plano de ação, com as datas sugeridas. */
export function RedemptionModal({ fund, onClose, onDone }: RedemptionModalProps) {
  const [form, setForm] = useState<RedemptionForm>(initialRedemptionForm);
  const [hint, setHint] = useState<DatesHint>({ status: 'idle', detail: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const latest = useRef(0);
  const valueTouched = useRef(false);

  const set = <K extends keyof RedemptionForm>(key: K, value: RedemptionForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const holdersRemote = useRemote(form.classId || null, loadHolders);
  const classHolders = holdersRemote?.status === 'ready' ? holdersRemote.data : null;
  /** Sem permissão de ver nomes, sem classe ou sem cotista com papel, o campo não aparece. */
  const holderOptions = classHolders?.seesNames ? classHolders.holders : [];

  /** Trocar de classe desfaz o cotista apontado, que era de outra classe. */
  const changeClass = (classId: string) =>
    setForm((current) => ({ ...current, classId, holderId: '' }));

  /** O cotista escolhido preenche o cliente com o nome, se o campo estiver vazio. */
  const changeHolder = (holderId: string) => {
    const holder = holderOptions.find((item) => item.id === holderId);
    setForm((current) => ({
      ...current,
      holderId,
      client: current.client.trim() === '' && holder ? holder.name : current.client,
    }));
  };

  /** Pede ao backend as datas e o valor estimado; a resposta atrasada de um pedido antigo é ignorada. */
  const suggest = async (order: string, sharesText: string, applyDates: boolean) => {
    if (parseIsoDate(order) === null) return;
    latest.current += 1;
    const request = latest.current;
    const keepValue = valueTouched.current;
    setHint({ status: 'loading', detail: '' });
    try {
      const suggestion = await getSuggestedDates(fund.fundo_id, order, parseDecimal(sharesText));
      if (request !== latest.current) return;
      const estimate = suggestion.valor_estimado;
      setForm((current) => ({
        ...current,
        quotation:
          applyDates && suggestion.datas ? suggestion.datas.data_de_cotizacao : current.quotation,
        settlement:
          applyDates && suggestion.datas ? suggestion.datas.data_de_liquidacao : current.settlement,
        value:
          !keepValue && estimate !== null && estimate !== undefined
            ? toInputNumber(estimate)
            : current.value,
      }));
      setHint(
        suggestion.datas
          ? { status: 'suggested', detail: '' }
          : { status: 'missing', detail: suggestion.falta_no_cadastro.join('; ') }
      );
    } catch {
      if (request === latest.current) setHint({ status: 'error', detail: '' });
    }
  };

  const submit = async () => {
    const built = buildRedemptionBody(fund.fundo_id, form);
    if (!built.ok) {
      setState({ busy: false, error: built.message });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createRedemption(built.body);
      onDone();
      onClose();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O resgate não foi lançado.',
      });
    }
  };

  const hintText = `${DATES_HINT[hint.status]}${hint.detail ? ` Falta: ${hint.detail}.` : ''}`;

  return (
    <Modal
      open
      title="Lançar resgate"
      subtitle={fund.fundo}
      className="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
            {state.busy ? 'Lançando…' : 'Lançar resgate'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Tipo">
            <Select value={form.kind} onChange={(event) => set('kind', event.target.value)}>
              {REDEMPTION_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {kindLabel(kind)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Classe (opcional)">
            <Select value={form.classId} onChange={(event) => changeClass(event.target.value)}>
              <option value="">O fundo inteiro</option>
              {fund.classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {holderOptions.length > 0 ? (
          <Field
            label="Cotista (do cadastro)"
            hint="Opcional: aponta o cotista do cadastro e preenche o cliente, se ele estiver vazio."
          >
            <Select value={form.holderId} onChange={(event) => changeHolder(event.target.value)}>
              <option value="">Nenhum cotista apontado</option>
              {holderOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Cliente">
            <TextInput
              value={form.client}
              onChange={(event) => set('client', event.target.value)}
            />
          </Field>
          <Field label="Código PCO (opcional)">
            <TextInput
              className="tnum"
              value={form.pco}
              onChange={(event) => set('pco', event.target.value)}
            />
          </Field>
        </div>

        <Field label="Data do pedido (opcional)">
          <DateInput
            value={form.order}
            onChange={(event) => {
              set('order', event.target.value);
              void suggest(event.target.value, form.shares, true);
            }}
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Data de cotização">
            <DateInput
              value={form.quotation}
              onChange={(event) => set('quotation', event.target.value)}
            />
          </Field>
          <Field label="Data de liquidação" hint={hintText}>
            <DateInput
              value={form.settlement}
              onChange={(event) => set('settlement', event.target.value)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Cotas (opcional)">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.shares}
              onChange={(event) => set('shares', event.target.value)}
              onBlur={() => void suggest(form.order, form.shares, false)}
            />
          </Field>
          <Field
            label="Valor (R$)"
            hint={form.shares.trim() ? 'Estimado pelas cotas; ajuste se preciso.' : undefined}
          >
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.value}
              onChange={(event) => {
                valueTouched.current = event.target.value.trim() !== '';
                set('value', event.target.value);
              }}
            />
          </Field>
        </div>

        <label className="flex items-center gap-2 text-body-md text-ink">
          <input
            type="checkbox"
            checked={form.total}
            onChange={(event) => set('total', event.target.checked)}
          />
          Resgate total
        </label>

        <Field label="Observação (opcional)">
          <TextArea value={form.note} onChange={(event) => set('note', event.target.value)} />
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
