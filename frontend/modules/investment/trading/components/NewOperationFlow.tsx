'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import { newOperationFormSchema, type ProspectOperationDraft } from '../schemas/trading.schemas';
import {
  createOperation,
  getPreview,
  getProspectOperationDraft,
  listClasses,
  searchAssets,
} from '../services/trading.service';
import {
  isStaleBase,
  parseAmount,
  SEGMENT_OPTIONS,
  suggestFromCategory,
  type SegmentId,
} from '../utils/tradingView';

type Asset = PickerOption & { category: string };

const loadClasses = () => listClasses();
const loadPreview = (key: string) => {
  const [classId, amount] = key.split('|');
  return getPreview(classId, amount ? Number(amount) : null);
};

interface Draft {
  classId: string;
  side: 'compra' | 'venda';
  asset: Asset | null;
  assetLabel: string;
  segment: SegmentId;
  privateCredit: boolean;
  issuer: string;
  indexer: string;
  amount: string;
  quantity: string;
  price: string;
  rate: string;
  maturity: string;
  thesis: string;
}

const EMPTY: Draft = {
  classId: '',
  side: 'compra',
  asset: null,
  assetLabel: '',
  segment: 'credito_privado',
  privateCredit: true,
  issuer: '',
  indexer: '',
  amount: '',
  quantity: '',
  price: '',
  rate: '',
  maturity: '',
  thesis: '',
};

/** O rascunho da Nova operação a partir de um ativo recomendado em Novos Ativos. */
function fromProspect(d: ProspectOperationDraft): Draft {
  const text = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));
  return {
    ...EMPTY,
    asset: d.instrumento
      ? { id: d.instrumento.id, label: d.instrumento.nome, category: d.categoria }
      : null,
    assetLabel: d.ativo,
    segment: d.segmento,
    privateCredit: d.credito_privado,
    issuer: d.emissor ?? '',
    indexer: d.indexador ?? '',
    amount: text(d.valor),
    rate: text(d.taxa),
    maturity: d.vencimento ?? '',
    thesis: d.tese,
  };
}

/**
 * Abrir operação (Operação › Trading › Esteira): o fundo e a classe, o ativo, o sentido, o
 * valor e a tese. Antes de abrir, mostra o que vai ficar congelado: a data-base, o PL, a
 * alçada e se a aprovação vai ao comitê. Vinda de um ativo recomendado em Novos Ativos, abre
 * preenchida e a operação volta ligada a ele.
 */
export function NewOperationFlow({
  open,
  onClose,
  prospect,
}: {
  open: boolean;
  onClose: () => void;
  prospect?: ProspectOperationDraft;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => (prospect ? fromProspect(prospect) : EMPTY));
  const [state, setState] = useState<{ sending: boolean; error: string | null }>({
    sending: false,
    error: null,
  });
  const classes = useRemote(open ? 'classes' : null, loadClasses);
  const amount = parseAmount(draft.amount);
  const preview = useRemote(
    open && draft.classId ? `${draft.classId}|${amount && amount > 0 ? amount : ''}` : null,
    loadPreview
  );

  if (!open) return null;
  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const close = () => {
    setDraft(EMPTY);
    setState({ sending: false, error: null });
    onClose();
  };

  const form = {
    classe_id: draft.classId,
    lado: draft.side,
    segmento: draft.segment,
    credito_privado: draft.side === 'compra' && draft.privateCredit,
    instrumento_id: draft.asset?.id ?? null,
    ativo: draft.assetLabel.trim() || draft.asset?.label || '',
    emissor: draft.issuer.trim() || null,
    indexador: draft.indexer.trim() || null,
    valor: amount ?? Number.NaN,
    quantidade: parseAmount(draft.quantity),
    preco: parseAmount(draft.price),
    taxa: parseAmount(draft.rate),
    vencimento: draft.maturity || null,
    tese: draft.thesis,
    ...(prospect ? { ativo_em_analise_id: prospect.ativo_em_analise_id } : {}),
  };
  const parsed = newOperationFormSchema.safeParse(form);
  const firstError = parsed.success ? null : parsed.error.issues[0]?.message;

  const submit = async () => {
    if (!parsed.success) return;
    setState({ sending: true, error: null });
    try {
      const id = await createOperation(parsed.data);
      close();
      router.push(`/operacao/trading/operacoes/${id}`);
    } catch (error) {
      setState({
        sending: false,
        error: error instanceof Error ? error.message : 'Não foi possível abrir a operação.',
      });
    }
  };

  const p = preview?.status === 'ready' ? preview.data : null;

  return (
    <SidePanel
      title="Nova operação"
      open
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!parsed.success || state.sending}
            onClick={() => void submit()}
          >
            {state.sending ? 'Abrindo…' : 'Abrir operação'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {prospect ? (
          <p className="rounded-md bg-canvas-soft p-3 text-body-md text-ink">
            Ativo recomendado em Oportunidades › Novos Ativos: o ativo, o valor e a recomendação
            (como tese) vieram da análise. Escolha o fundo e a classe e confira.
          </p>
        ) : null}
        {classes?.status === 'error' ? <ErrorState>{classes.message}</ErrorState> : null}
        <Field label="Fundo e classe">
          <Select value={draft.classId} onChange={(event) => set({ classId: event.target.value })}>
            <option value="">Escolha…</option>
            {classes?.status === 'ready'
              ? classes.data.map((c) => (
                  <option key={c.classe_id} value={c.classe_id}>
                    {c.fundo_nome} · {c.classe_nome}
                  </option>
                ))
              : null}
          </Select>
        </Field>
        <Field label="Ativo do cadastro" hint="Opcional para ativo ainda não cadastrado.">
          <SearchPicker
            label="Buscar ativo"
            placeholder="Ticker, ISIN, código CETIP ou nome"
            value={draft.asset}
            search={searchAssets}
            emptyMessage="Nenhum ativo do cadastro com esse termo."
            onChange={(asset) => {
              if (!asset) {
                set({ asset: null });
                return;
              }
              const suggestion = suggestFromCategory(asset.category);
              set({
                asset,
                assetLabel: asset.label,
                segment: suggestion.segment ?? draft.segment,
                privateCredit: suggestion.privateCredit,
              });
            }}
          />
        </Field>
        <Field label="Descrição do ativo">
          <TextInput
            value={draft.assetLabel}
            onChange={(event) => set({ assetLabel: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Sentido">
            <Select
              value={draft.side}
              onChange={(event) => set({ side: event.target.value as Draft['side'] })}
            >
              <option value="compra">Compra</option>
              <option value="venda">Venda</option>
            </Select>
          </Field>
          <Field label="Segmento">
            <Select
              value={draft.segment}
              onChange={(event) => set({ segment: event.target.value as SegmentId })}
            >
              {SEGMENT_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {draft.side === 'compra' ? (
          <label className="flex items-start gap-2 text-body-md text-ink">
            <input
              type="checkbox"
              className="mt-1"
              checked={draft.privateCredit}
              onChange={(event) => set({ privateCredit: event.target.checked })}
            />
            <span>
              Crédito privado
              <span className="block text-caption text-ink-mute">
                Compra de crédito privado passa pela análise. Num FIDC, marque à mão.
              </span>
            </span>
          </label>
        ) : null}
        <div className="grid grid-cols-3 gap-3">
          <Field label="Valor (R$)">
            <TextInput
              inputMode="decimal"
              className="tnum"
              value={draft.amount}
              onChange={(event) => set({ amount: event.target.value })}
            />
          </Field>
          <Field label="Quantidade">
            <TextInput
              inputMode="decimal"
              className="tnum"
              value={draft.quantity}
              onChange={(event) => set({ quantity: event.target.value })}
            />
          </Field>
          <Field label="Preço">
            <TextInput
              inputMode="decimal"
              className="tnum"
              value={draft.price}
              onChange={(event) => set({ price: event.target.value })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Emissor">
            <TextInput
              value={draft.issuer}
              onChange={(event) => set({ issuer: event.target.value })}
            />
          </Field>
          <Field label="Indexador">
            <TextInput
              value={draft.indexer}
              onChange={(event) => set({ indexer: event.target.value })}
            />
          </Field>
          <Field label="Taxa (% a.a.)">
            <TextInput
              inputMode="decimal"
              className="tnum"
              value={draft.rate}
              onChange={(event) => set({ rate: event.target.value })}
            />
          </Field>
          <Field label="Vencimento">
            <DateInput
              value={draft.maturity}
              onChange={(event) => set({ maturity: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Tese">
          <TextArea
            rows={4}
            value={draft.thesis}
            onChange={(event) => set({ thesis: event.target.value })}
          />
        </Field>

        {p ? (
          <PanelSection title="O que fica congelado na solicitação">
            <FactList
              items={[
                [
                  'Data-base',
                  p.data_base ? (
                    <span
                      key="d"
                      className={`tnum ${isStaleBase(p.idade_da_carteira_dias) ? 'text-overdue' : ''}`}
                    >
                      {formatDate(p.data_base)}
                      {p.idade_da_carteira_dias !== null
                        ? ` (${formatNumber(p.idade_da_carteira_dias)} dias)`
                        : ''}
                    </span>
                  ) : (
                    'Sem carteira da classe: vai ao comitê e o pré-trade não roda'
                  ),
                ],
                [
                  'PL',
                  <span key="pl" className="tnum">
                    {formatCurrency(p.pl)}
                  </span>,
                ],
                [
                  'Alçada',
                  <span key="a" className="tnum">
                    {formatNumber(p.limite_pct, 2)}% do PL{p.limite_padrao ? ' (padrão)' : ''}
                  </span>,
                ],
                [
                  'Valor em % do PL',
                  <span key="pct" className="tnum">
                    {p.pct_pl === null ? '—' : `${formatNumber(p.pct_pl, 2)}%`}
                  </span>,
                ],
                [
                  'Aprovação',
                  p.exige_comite === null
                    ? 'Informe o valor'
                    : p.exige_comite
                      ? 'Vai ao comitê (acima da alçada)'
                      : 'Dentro da alçada do gestor',
                ],
              ]}
            />
          </PanelSection>
        ) : null}

        {firstError && draft.classId ? (
          <p className="text-caption text-ink-mute">{firstError}</p>
        ) : null}
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </SidePanel>
  );
}

export function NewOperationButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        Nova operação
      </Button>
      <NewOperationFlow open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const loadProspectDraft = (prospectId: string) => getProspectOperationDraft(prospectId);

/**
 * `?nova_operacao_do_ativo=`: o ativo recomendado em Oportunidades › Novos Ativos abre a Nova
 * operação preenchida (pedido do usuário de 17/11/2026). Fechar tira o parâmetro da URL.
 */
export function ProspectOperationLauncher({ canRequest }: { canRequest: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const parsed = z.uuid().safeParse(params.get('nova_operacao_do_ativo'));
  const prospectId = parsed.success && canRequest ? parsed.data : null;
  const draft = useRemote(prospectId, loadProspectDraft);
  const close = () => {
    const next = new URLSearchParams(params.toString());
    next.delete('nova_operacao_do_ativo');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  if (!prospectId || !draft || draft.status === 'loading') return null;
  if (draft.status === 'error') {
    return (
      <ErrorState title="Não foi possível abrir a operação do ativo" code={draft.code}>
        {draft.message}
      </ErrorState>
    );
  }
  return <NewOperationFlow key={prospectId} open onClose={close} prospect={draft.data} />;
}
