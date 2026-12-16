'use client';

import { useState } from 'react';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { boletaSignal } from '@/shared/lib/boletaSignal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { InstrumentOption } from '../schemas/movements.schemas';
import {
  editBoleta,
  listBoletaRevisions,
  listClassOptions,
  searchInstruments,
} from '../services/movements.service';
import { BOLETA_KINDS, parseDecimalInput } from '../utils/boletaInput';
import {
  buildEditBody,
  describeRevision,
  type BoletaEditDraft,
  type EditableBoleta,
} from '../utils/boletaEdit';

const loadClasses = () => listClassOptions();
const loadRevisions = (key: string) => listBoletaRevisions(key.split('|')[0]);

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

/** Número como se digita no Brasil: vírgula decimal, sem milhar. */
const typed = (value: number) => String(value).replace('.', ',');

/**
 * Corrige uma boleta registrada (`lancar_boleta`). A boleta não é apagada nem refeita: a correção
 * muda o registro e guarda o antes, o depois, o motivo e o autor. A boleta cumprida ou cancelada
 * não se edita; a ligada a uma operação da esteira mantém o tipo, a subclasse e o ativo.
 */
export function EditBoletaButton({
  boleta,
  instrumentLabel,
  subject,
  linked,
}: {
  boleta: EditableBoleta;
  instrumentLabel: string | null;
  subject: string;
  /** Ligada a uma operação da esteira: tipo, subclasse e ativo ficam travados. */
  linked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const classes = useRemote(open ? 'classes' : null, loadClasses);
  const [kind, setKind] = useState(boleta.tipo);
  const [classId, setClassId] = useState(boleta.classeId);
  const [asset, setAsset] = useState<PickerOption | null>(
    boleta.instrumentoId ? { id: boleta.instrumentoId, label: instrumentLabel ?? 'Ativo' } : null
  );
  const [tradeDate, setTradeDate] = useState(boleta.dataOperacao);
  const [settlementDate, setSettlementDate] = useState(boleta.dataLiquidacao ?? '');
  const [quantity, setQuantity] = useState(typed(boleta.quantidade));
  const [price, setPrice] = useState(typed(boleta.preco));
  const [costs, setCosts] = useState(typed(boleta.custos));
  const [counterparty, setCounterparty] = useState(boleta.contraparte ?? '');
  const [reason, setReason] = useState('');

  const reset = () => {
    setKind(boleta.tipo);
    setClassId(boleta.classeId);
    setAsset(
      boleta.instrumentoId ? { id: boleta.instrumentoId, label: instrumentLabel ?? 'Ativo' } : null
    );
    setTradeDate(boleta.dataOperacao);
    setSettlementDate(boleta.dataLiquidacao ?? '');
    setQuantity(typed(boleta.quantidade));
    setPrice(typed(boleta.preco));
    setCosts(typed(boleta.custos));
    setCounterparty(boleta.contraparte ?? '');
    setReason('');
  };

  const submit = async () => {
    const draft: BoletaEditDraft = {
      tipo: kind,
      classeId: classId,
      instrumentoId: asset?.id ?? null,
      dataOperacao: tradeDate,
      dataLiquidacao: settlementDate,
      quantidade: parseDecimalInput(quantity),
      preco: parseDecimalInput(price),
      custos: costs.trim() ? parseDecimalInput(costs) : 0,
      contraparte: counterparty,
    };
    if (!(draft.quantidade > 0)) throw new Error('Informe a quantidade (maior que zero).');
    if (!(draft.preco > 0)) throw new Error('Informe o preço (maior que zero).');
    if (!(draft.custos >= 0)) throw new Error('Os custos não podem ser negativos.');
    if (!draft.dataOperacao) throw new Error('Informe a data da operação.');
    const changes = buildEditBody(boleta, draft);
    if (Object.keys(changes).length === 0) throw new Error('Nada mudou na boleta.');
    await editBoleta(boleta.id, changes, requireReason(reason));
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Editar boleta ${subject}`}
        onClick={(event) => {
          event.stopPropagation();
          reset();
          setOpen(true);
        }}
      >
        Editar
      </Button>
      {open ? (
        <ActionModal
          title="Editar boleta"
          subtitle={subject}
          submitLabel="Salvar correção"
          onSubmit={submit}
          onDone={() => boletaSignal.notify()}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            A correção fica guardada com o antes, o depois, o motivo e o autor.
            {linked
              ? ' A boleta já está ligada a uma operação da esteira: o tipo, a subclasse e o ativo não mudam.'
              : ''}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo">
              <Select
                value={kind}
                disabled={linked}
                onChange={(event) => setKind(event.target.value as typeof kind)}
              >
                {BOLETA_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Fundo e subclasse">
              <Select
                value={classId}
                disabled={linked}
                onChange={(event) => setClassId(event.target.value)}
              >
                {classes?.status === 'ready' ? (
                  classes.data.map((item) => (
                    <option key={item.classe_id} value={item.classe_id}>
                      {item.fundo_nome}
                      {item.classe_nome ? ` · ${item.classe_nome}` : ''}
                    </option>
                  ))
                ) : (
                  <option value={classId}>Carregando…</option>
                )}
              </Select>
            </Field>
          </div>
          <Field label="Ativo">
            {linked ? (
              <p className="text-body-md text-ink">{instrumentLabel ?? '—'}</p>
            ) : (
              <SearchPicker
                label="Buscar ativo"
                placeholder="Ticker, ISIN, código CETIP ou nome"
                value={asset}
                onChange={setAsset}
                search={searchAssets}
                emptyMessage="Nenhum ativo do cadastro com esse termo."
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data da operação">
              <DateInput value={tradeDate} onChange={(event) => setTradeDate(event.target.value)} />
            </Field>
            <Field label="Data de liquidação">
              <DateInput
                value={settlementDate}
                onChange={(event) => setSettlementDate(event.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Quantidade">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
            </Field>
            <Field label="Preço">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </Field>
            <Field label="Custos">
              <TextInput
                inputMode="decimal"
                className="tnum"
                value={costs}
                onChange={(event) => setCosts(event.target.value)}
              />
            </Field>
          </div>
          <Field label="Contraparte">
            <TextInput
              value={counterparty}
              onChange={(event) => setCounterparty(event.target.value)}
            />
          </Field>
          <Field label="Motivo da correção">
            <TextArea
              rows={3}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

function RevisionsList({ boletaId }: { boletaId: string }) {
  const remote = useRemote(`${boletaId}|revisoes`, loadRevisions);
  if (!remote || remote.status === 'loading') {
    return <p className="text-body-md text-ink-mute">Carregando as correções…</p>;
  }
  if (remote.status === 'error') {
    return (
      <p role="alert" className="text-body-md text-destructive">
        {remote.message}
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-4">
      {remote.data.map((revision) => (
        <li key={revision.id} className="flex flex-col gap-1 border-b border-hairline pb-3">
          <span className="tnum text-caption text-ink-mute">
            {formatDate(revision.corrigida_em.slice(0, 10))} ·{' '}
            {revision.corrigida_por ?? 'Sem autor'}
          </span>
          <span className="text-body-md text-ink">{revision.motivo}</span>
          <ul className="flex flex-col gap-0.5 text-body-md text-ink-secondary">
            {describeRevision(revision.antes, revision.depois).map((line) => (
              <li key={line.field}>
                {line.label}: <span className="tnum">{line.before}</span> →{' '}
                <span className="tnum">{line.after}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/** O histórico de correções da boleta (só aparece quando ela já foi corrigida). */
export function BoletaRevisionsButton({
  boletaId,
  subject,
  count,
}: {
  boletaId: string;
  subject: string;
  count: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Ver as ${count} correções da boleta ${subject}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        Editada ({count})
      </Button>
      <Modal
        title="Correções da boleta"
        subtitle={subject}
        open={open}
        onClose={() => setOpen(false)}
        footer={
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Fechar
          </Button>
        }
      >
        {open ? <RevisionsList boletaId={boletaId} /> : null}
      </Modal>
    </>
  );
}
