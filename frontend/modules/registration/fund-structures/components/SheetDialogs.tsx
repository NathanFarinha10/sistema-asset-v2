'use client';

import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import {
  ACCOUNT_KIND_LABELS,
  ACCOUNT_TYPE_LABELS,
  ANBIMA_CLASS_LABELS,
  HURDLE_KIND_LABELS,
  PERFORMANCE_METHOD_LABELS,
  PERFORMANCE_PERIOD_LABELS,
  TARGET_AUDIENCE_LABELS,
  TAXATION_LABELS,
  type AccountView,
} from '@/shared/config/fundSheet';

import type { FundClass, FundDetail } from '../schemas/fund.schemas';
import { createAccount, updateAccount, updateClass, updateFund } from '../services/fund.service';
import {
  toAccountForm,
  toAccountPayload,
  toClassSheetForm,
  toClassSheetPayload,
  toFundSheetForm,
  toFundSheetPayload,
  type AccountForm,
  type ClassSheetForm,
  type FundSheetForm,
  type PerformanceForm,
} from '../utils/sheetForm';

/**
 * Os formulários da ficha completa (pacote pagina-fundo, decisão 4): a ficha do fundo, a ficha
 * da subclasse (vazio = vale o do fundo) e a conta. Só vai para a API o que mudou.
 */

type Status = { busy: boolean; error: string | null };

function Options({ labels, empty }: { labels: Record<string, string>; empty: string }) {
  return (
    <>
      <option value="">{empty}</option>
      {Object.entries(labels).map(([id, label]) => (
        <option key={id} value={id}>
          {label}
        </option>
      ))}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h3 className="text-heading-md text-ink-heading">{title}</h3>
      {children}
    </section>
  );
}

function SheetModal({
  title,
  subtitle,
  status,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  subtitle: string;
  status: Status;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      title={title}
      subtitle={subtitle}
      open
      onClose={onClose}
      className="max-w-3xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={status.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={onSubmit} disabled={status.busy}>
            {status.busy ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {children}
        {status.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {status.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** A taxa de performance: taxa, régua, periodicidade, método e linha d'água. */
function PerformanceFields({
  value,
  onChange,
  inheritHint,
}: {
  value: PerformanceForm;
  onChange: (next: PerformanceForm) => void;
  inheritHint?: string;
}) {
  const set = (change: Partial<PerformanceForm>) => onChange({ ...value, ...change });
  return (
    <Section title="Taxa de performance">
      {inheritHint ? <p className="text-caption text-ink-mute">{inheritHint}</p> : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Field label="Taxa (%)" hint="Sobre o que exceder a régua.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={value.taxa}
            onChange={(e) => set({ taxa: e.target.value })}
          />
        </Field>
        <Field label="Régua">
          <Select value={value.forma} onChange={(e) => set({ forma: e.target.value })}>
            <Options labels={HURDLE_KIND_LABELS} empty="Escolha" />
          </Select>
        </Field>
        <Field label="Índice" hint="CDI, IPCA, IBOVESPA.">
          <TextInput value={value.indice} onChange={(e) => set({ indice: e.target.value })} />
        </Field>
        {value.forma === 'percentual' || value.forma === 'spread' ? (
          <Field label={value.forma === 'percentual' ? '% do índice' : 'Spread (% a.a.)'}>
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={value.valor}
              onChange={(e) => set({ valor: e.target.value })}
            />
          </Field>
        ) : null}
        <Field label="Periodicidade">
          <Select
            value={value.periodicidade}
            onChange={(e) => set({ periodicidade: e.target.value })}
          >
            <Options labels={PERFORMANCE_PERIOD_LABELS} empty="Escolha" />
          </Select>
        </Field>
        <Field label="Método">
          <Select value={value.metodo} onChange={(e) => set({ metodo: e.target.value })}>
            <Options labels={PERFORMANCE_METHOD_LABELS} empty="Escolha" />
          </Select>
        </Field>
        <Field label="Linha d'água">
          <Select value={value.linha_dagua} onChange={(e) => set({ linha_dagua: e.target.value })}>
            <option value="">Não informado</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </Select>
        </Field>
      </div>
    </Section>
  );
}

function FeeFields<T extends { taxa_maxima_administracao: string; taxa_saida: string }>({
  form,
  set,
}: {
  form: T;
  set: (change: Partial<T>) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Taxa máxima de administração (% a.a.)">
        <TextInput
          className="tnum"
          inputMode="decimal"
          value={form.taxa_maxima_administracao}
          onChange={(e) => set({ taxa_maxima_administracao: e.target.value } as Partial<T>)}
        />
      </Field>
      <Field label="Taxa de saída (%)">
        <TextInput
          className="tnum"
          inputMode="decimal"
          value={form.taxa_saida}
          onChange={(e) => set({ taxa_saida: e.target.value } as Partial<T>)}
        />
      </Field>
    </div>
  );
}

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

/* ------------------------------------ fundo ------------------------------------ */

export function FundSheetModal({
  fund,
  onClose,
  onSaved,
}: {
  fund: FundDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<FundSheetForm>(() => toFundSheetForm(fund.ficha));
  const [status, setStatus] = useState<Status>({ busy: false, error: null });
  const set = (change: Partial<FundSheetForm>) => setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = toFundSheetPayload(form, fund.ficha);
    if (!parsed.ok) return setStatus({ busy: false, error: parsed.error });
    if (Object.keys(parsed.value).length === 0) {
      return setStatus({ busy: false, error: 'Nada mudou.' });
    }
    setStatus({ busy: true, error: null });
    try {
      await updateFund(fund.id, { ficha: parsed.value });
      onSaved();
    } catch (error) {
      setStatus({ busy: false, error: errorText(error, 'A ficha não foi salva.') });
    }
  };

  return (
    <SheetModal
      title="Ficha completa do fundo"
      subtitle="Vale para todas as subclasses; a ficha da subclasse pode mudar campo a campo."
      status={status}
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <PerformanceFields
        value={form.performance}
        onChange={(performance) => set({ performance })}
      />
      <Section title="Outras taxas">
        <FeeFields form={form} set={set} />
      </Section>
      <Section title="Classificação e público">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Field label="Classe ANBIMA">
            <Select
              value={form.classe_anbima}
              onChange={(e) => set({ classe_anbima: e.target.value })}
            >
              <Options labels={ANBIMA_CLASS_LABELS} empty="Não informada" />
            </Select>
          </Field>
          <Field label="Público-alvo">
            <Select
              value={form.publico_alvo}
              onChange={(e) => set({ publico_alvo: e.target.value })}
            >
              <Options labels={TARGET_AUDIENCE_LABELS} empty="Não informado" />
            </Select>
          </Field>
          <Field label="Tributação">
            <Select value={form.tributacao} onChange={(e) => set({ tributacao: e.target.value })}>
              <Options labels={TAXATION_LABELS} empty="Não informada" />
            </Select>
          </Field>
        </div>
      </Section>
      <Section title="Agência de rating">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[14rem_1fr]">
          <Field label="CNPJ">
            <TextInput
              className="tnum"
              value={form.rating_cnpj}
              onChange={(e) => set({ rating_cnpj: e.target.value })}
            />
          </Field>
          <Field label="Nome">
            <TextInput
              value={form.rating_nome}
              onChange={(e) => set({ rating_nome: e.target.value })}
            />
          </Field>
        </div>
      </Section>
      <Section title="Valores mínimos (R$) e início">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Field label="Aplicação inicial">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.aplicacao_inicial}
              onChange={(e) => set({ aplicacao_inicial: e.target.value })}
            />
          </Field>
          <Field label="Movimentação">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.movimentacao}
              onChange={(e) => set({ movimentacao: e.target.value })}
            />
          </Field>
          <Field label="Saldo">
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={form.saldo}
              onChange={(e) => set({ saldo: e.target.value })}
            />
          </Field>
          <Field label="Início do fundo">
            <DateInput value={form.inicio} onChange={(e) => set({ inicio: e.target.value })} />
          </Field>
        </div>
      </Section>
      <Field label="Observações">
        <TextArea
          rows={3}
          value={form.observacoes}
          onChange={(e) => set({ observacoes: e.target.value })}
        />
      </Field>
    </SheetModal>
  );
}

/* ------------------------------------ subclasse ------------------------------------ */

export function ClassSheetModal({
  fundClass,
  onClose,
  onSaved,
}: {
  fundClass: FundClass;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ClassSheetForm>(() => toClassSheetForm(fundClass.ficha));
  const [status, setStatus] = useState<Status>({ busy: false, error: null });
  const set = (change: Partial<ClassSheetForm>) =>
    setForm((current) => ({ ...current, ...change }));

  const submit = async () => {
    const parsed = toClassSheetPayload(form, fundClass.ficha);
    if (!parsed.ok) return setStatus({ busy: false, error: parsed.error });
    if (Object.keys(parsed.value).length === 0) {
      return setStatus({ busy: false, error: 'Nada mudou.' });
    }
    setStatus({ busy: true, error: null });
    try {
      await updateClass(fundClass.id, { ficha: parsed.value });
      onSaved();
    } catch (error) {
      setStatus({ busy: false, error: errorText(error, 'A ficha da subclasse não foi salva.') });
    }
  };

  const days = (key: keyof ClassSheetForm, label: string) => (
    <Field label={label}>
      <TextInput
        className="tnum"
        inputMode="numeric"
        value={form[key] as string}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <SheetModal
      title={`Ficha da subclasse ${fundClass.nome}`}
      subtitle="Campo em branco vale o do fundo. Preencha só o que a subclasse tem de diferente."
      status={status}
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <PerformanceFields
        value={form.performance}
        onChange={(performance) => set({ performance })}
        inheritHint="Em branco, vale a taxa de performance do fundo."
      />
      <Section title="Outras taxas">
        <FeeFields form={form} set={set} />
      </Section>
      <Section title="Público e tributação">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Público-alvo">
            <Select
              value={form.publico_alvo}
              onChange={(e) => set({ publico_alvo: e.target.value })}
            >
              <Options labels={TARGET_AUDIENCE_LABELS} empty="O do fundo" />
            </Select>
          </Field>
          <Field label="Tributação">
            <Select value={form.tributacao} onChange={(e) => set({ tributacao: e.target.value })}>
              <Options labels={TAXATION_LABELS} empty="A do fundo" />
            </Select>
          </Field>
        </div>
      </Section>
      <Section title="Prazos, em dias depois do pedido">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {days('aplicacao_cotizacao', 'Aplicação: cotização')}
          {days('aplicacao_liquidacao', 'Aplicação: liquidação')}
          {days('resgate_cotizacao', 'Resgate: cotização')}
          {days('resgate_liquidacao', 'Resgate: liquidação')}
        </div>
        <Field label="Os prazos contam em" className="sm:w-56">
          <Select value={form.contagem} onChange={(e) => set({ contagem: e.target.value })}>
            <option value="">Os do fundo</option>
            <option value="uteis">Dias úteis</option>
            <option value="corridos">Dias corridos</option>
          </Select>
        </Field>
      </Section>
      <Field label="Observações">
        <TextArea
          rows={3}
          value={form.observacoes}
          onChange={(e) => set({ observacoes: e.target.value })}
        />
      </Field>
    </SheetModal>
  );
}

/* ------------------------------------ conta ------------------------------------ */

export function AccountModal({
  fund,
  account,
  onClose,
  onSaved,
}: {
  fund: FundDetail;
  account?: AccountView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<AccountForm>(() => toAccountForm(account));
  const [status, setStatus] = useState<Status>({ busy: false, error: null });
  const set = (change: Partial<AccountForm>) => setForm((current) => ({ ...current, ...change }));
  const liveClasses = fund.classes.filter((c) => !c.encerrada);

  const submit = async () => {
    const parsed = toAccountPayload(form, account);
    if (!parsed.ok) return setStatus({ busy: false, error: parsed.error });
    if (account && Object.keys(parsed.value).length === 0) {
      return setStatus({ busy: false, error: 'Nada mudou.' });
    }
    setStatus({ busy: true, error: null });
    try {
      if (account) await updateAccount(fund.id, account.id, parsed.value);
      else await createAccount(fund.id, parsed.value);
      onSaved();
    } catch (error) {
      setStatus({ busy: false, error: errorText(error, 'A conta não foi salva.') });
    }
  };

  return (
    <SheetModal
      title={account ? `Editar conta ${account.rotulo}` : 'Nova conta'}
      subtitle="A versão anterior fica no histórico. Só uma conta é a principal do fundo."
      status={status}
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Rótulo" hint="A finalidade: Liquidação B3, Movimento.">
          <TextInput value={form.rotulo} onChange={(e) => set({ rotulo: e.target.value })} />
        </Field>
        <Field label="Tipo">
          <Select value={form.tipo} onChange={(e) => set({ tipo: e.target.value })}>
            {Object.entries(ACCOUNT_KIND_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Titular">
          <Select value={form.classe_id} onChange={(e) => set({ classe_id: e.target.value })}>
            <option value="">O fundo</option>
            {liveClasses.map((c) => (
              <option key={c.id} value={c.id}>
                Subclasse {c.nome}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
        <Field label="Banco (COMPE)">
          <TextInput
            className="tnum"
            inputMode="numeric"
            maxLength={3}
            value={form.banco_codigo}
            onChange={(e) => set({ banco_codigo: e.target.value })}
          />
        </Field>
        <Field label="Nome do banco" className="sm:col-span-2">
          <TextInput
            value={form.banco_nome}
            onChange={(e) => set({ banco_nome: e.target.value })}
          />
        </Field>
        <Field label="Agência">
          <TextInput
            className="tnum"
            value={form.agencia}
            onChange={(e) => set({ agencia: e.target.value })}
          />
        </Field>
        <Field label="Conta">
          <TextInput
            className="tnum"
            value={form.conta}
            onChange={(e) => set({ conta: e.target.value })}
          />
        </Field>
        <Field label="Dígito">
          <TextInput
            className="tnum"
            maxLength={2}
            value={form.digito}
            onChange={(e) => set({ digito: e.target.value })}
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Tipo de conta bancária">
          <Select
            value={form.tipo_de_conta}
            onChange={(e) => set({ tipo_de_conta: e.target.value })}
          >
            <Options labels={ACCOUNT_TYPE_LABELS} empty="Não informado" />
          </Select>
        </Field>
        <Field label="Moeda">
          <TextInput
            maxLength={3}
            value={form.moeda}
            onChange={(e) => set({ moeda: e.target.value })}
          />
        </Field>
        <Field label="Identificador" hint="IBAN, SWIFT, ISPB ou a conta na B3.">
          <TextInput
            value={form.identificador}
            onChange={(e) => set({ identificador: e.target.value })}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-body-md text-ink">
        <input
          type="checkbox"
          checked={form.principal}
          onChange={(e) => set({ principal: e.target.checked })}
        />
        Conta principal do fundo (tira a marca da principal atual)
      </label>
      <Field label="Observações">
        <TextArea
          rows={2}
          value={form.observacoes}
          onChange={(e) => set({ observacoes: e.target.value })}
        />
      </Field>
    </SheetModal>
  );
}
