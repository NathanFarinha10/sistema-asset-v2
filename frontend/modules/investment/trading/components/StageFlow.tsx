'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { OperationDetail } from '../schemas/trading.schemas';
import { recordStage, type StageAction } from '../services/trading.service';
import { parseAmount } from '../utils/tradingView';

type Mode = 'analise' | 'pretrade' | 'aprovacao' | 'ordem' | 'conferencia' | 'cancelar';

const ACTIONS: Record<Mode, StageAction> = {
  analise: 'analysis',
  pretrade: 'pretrade',
  aprovacao: 'approval',
  ordem: 'order',
  conferencia: 'check',
  cancelar: 'cancel',
};

const TITLES: Record<Mode, string> = {
  analise: 'Registrar a análise',
  pretrade: 'Rodar o pré-trade',
  aprovacao: 'Registrar a aprovação',
  ordem: 'Registrar a ordem',
  conferencia: 'Conferir com o livro',
  cancelar: 'Cancelar a operação',
};

const RESULT_OPTIONS: Record<Exclude<Mode, 'pretrade' | 'cancelar'>, [string, string][]> = {
  analise: [
    ['positivo', 'Favorável'],
    ['ressalvas', 'Favorável com ressalvas'],
    ['negativo', 'Desfavorável (reprova)'],
  ],
  aprovacao: [
    ['positivo', 'Aprovada'],
    ['ressalvas', 'Aprovada com ressalvas'],
    ['negativo', 'Reprovada'],
  ],
  ordem: [
    ['positivo', 'Ordem enviada'],
    ['ressalvas', 'Ordem parcial'],
    ['negativo', 'Ordem cancelada (cancela a operação)'],
  ],
  conferencia: [
    ['positivo', 'Conferida'],
    ['ressalvas', 'Conferida com divergência'],
    ['negativo', 'Não executada (cancela a operação)'],
  ],
};

export interface StageFlowProps {
  mode: Mode | null;
  operation: OperationDetail;
  today: string;
  onClose: () => void;
  onDone: () => void;
}

/**
 * O registro de uma etapa da esteira (ou o cancelamento). O servidor confere a ordem, a
 * segregação de funções, a alçada e as boletas; a tela mostra a mensagem dele.
 */
export function StageFlow({ mode, operation, today, onClose, onDone }: StageFlowProps) {
  const [result, setResult] = useState('positivo');
  const [note, setNote] = useState('');
  const [itemId, setItemId] = useState('');
  const [orderDate, setOrderDate] = useState(today);
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [entries, setEntries] = useState<string[]>([]);
  const [state, setState] = useState<{ sending: boolean; error: string | null }>({
    sending: false,
    error: null,
  });

  if (!mode) return null;

  const reset = () => {
    setResult('positivo');
    setNote('');
    setItemId('');
    setEntries([]);
    setState({ sending: false, error: null });
  };
  const close = () => {
    reset();
    onClose();
  };

  const payload = (): unknown => {
    switch (mode) {
      case 'analise':
        return { resultado: result, parecer: note };
      case 'pretrade':
        return { parecer: note || null };
      case 'aprovacao':
        return { resultado: result, parecer: note, item_ata_id: itemId || null };
      case 'ordem':
        return {
          resultado: result,
          parecer: note || null,
          data: orderDate,
          quantidade: parseAmount(quantity),
          preco: parseAmount(price),
          contraparte: counterparty || null,
        };
      case 'conferencia':
        return { resultado: result, parecer: note || null, lancamentos: entries };
      case 'cancelar':
        return { motivo: note };
    }
  };

  const needsNote = mode === 'analise' || mode === 'aprovacao' || mode === 'cancelar';
  const blocked =
    (needsNote && note.trim().length < (mode === 'cancelar' ? 5 : 1)) ||
    (mode === 'conferencia' && result !== 'negativo' && entries.length === 0) ||
    (mode === 'aprovacao' && result !== 'negativo' && operation.alcada.exige_comite && !itemId);

  const submit = async () => {
    setState({ sending: true, error: null });
    try {
      await recordStage(operation.id, ACTIONS[mode], payload());
      reset();
      onDone();
    } catch (error) {
      setState({
        sending: false,
        error: error instanceof Error ? error.message : 'Não foi possível registrar.',
      });
    }
  };

  return (
    <SidePanel
      title={TITLES[mode]}
      open
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Voltar
          </Button>
          <Button
            variant="primary"
            disabled={blocked || state.sending}
            onClick={() => void submit()}
          >
            {state.sending
              ? 'Registrando…'
              : mode === 'pretrade'
                ? 'Rodar e registrar'
                : 'Registrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body-md text-ink-secondary">
          {operation.lado_nome} {operation.ativo} · {operation.fundo_nome} ·{' '}
          <span className="tnum">{formatCurrency(operation.valor)}</span>
        </p>

        {mode === 'pretrade' ? (
          <p className="text-body-md text-ink-secondary">
            A simulação roda no servidor sobre a carteira de{' '}
            <span className="tnum">{formatDate(operation.alcada.data_base)}</span>, a mesma da
            alçada, e o impacto fica congelado na etapa. Bloqueante desenquadra; alerta vira
            ressalva.
          </p>
        ) : null}

        {mode !== 'pretrade' && mode !== 'cancelar' ? (
          <Field label="Resultado">
            <Select value={result} onChange={(event) => setResult(event.target.value)}>
              {RESULT_OPTIONS[mode].map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {mode === 'aprovacao' ? (
          <Field
            label="Item da ata do comitê"
            hint={
              operation.alcada.exige_comite
                ? 'Solicitada com o comitê: a aprovação precisa do item da ata que nomeia esta operação.'
                : 'Solicitada sem o comitê. Quem solicitou não aprova; um item da ata é opcional.'
            }
          >
            <Select value={itemId} onChange={(event) => setItemId(event.target.value)}>
              <option value="">Sem ata</option>
              {operation.itens_disponiveis.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatDate(item.data_reuniao)} · {item.ata_titulo} (v{item.ata_versao}) ·{' '}
                  {item.ativo} até {formatCurrency(item.valor_maximo)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {mode === 'ordem' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data da ordem">
              <DateInput
                value={orderDate}
                max={today}
                onChange={(e) => setOrderDate(e.target.value)}
              />
            </Field>
            <Field label="Contraparte">
              <TextInput value={counterparty} onChange={(e) => setCounterparty(e.target.value)} />
            </Field>
            <Field label="Quantidade">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>
            <Field label="Preço">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </Field>
          </div>
        ) : null}

        {mode === 'conferencia' ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-body-md text-ink">
              Boletas do livro que a executaram
            </legend>
            {operation.boletas_candidatas.length === 0 ? (
              <p className="text-body-md text-ink-mute">
                Nenhuma boleta da classe, do mesmo sentido e sem operação desde a aprovação. Lance a
                boleta em Backoffice › Livro de transações.
              </p>
            ) : (
              operation.boletas_candidatas.map((b) => (
                <label key={b.lancamento_id} className="flex items-start gap-2 text-body-md">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={entries.includes(b.lancamento_id)}
                    onChange={(event) =>
                      setEntries((current) =>
                        event.target.checked
                          ? [...current, b.lancamento_id]
                          : current.filter((id) => id !== b.lancamento_id)
                      )
                    }
                  />
                  <span className="flex flex-col">
                    <span>
                      <span className="tnum">{formatDate(b.data_operacao)}</span> ·{' '}
                      {b.instrumento_nome ?? b.descricao}
                    </span>
                    <span className="tnum text-caption text-ink-mute">
                      {formatNumber(b.quantidade, 6)} · {formatCurrency(b.valor)}
                    </span>
                  </span>
                </label>
              ))
            )}
          </fieldset>
        ) : null}

        <Field
          label={mode === 'cancelar' ? 'Motivo' : needsNote ? 'Parecer' : 'Parecer (opcional)'}
        >
          <TextArea rows={4} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </SidePanel>
  );
}

export type { Mode as StageMode };
