'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, Select, TextInput } from '@/shared/components/ui/Field';
import { Modal } from '@/shared/components/ui/Modal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj } from '@/shared/utils/format';

import { fundFormSchema, type FundDetail, type FundForm } from '../schemas/fund.schemas';
import { createFund, listFundUsers, updateFund } from '../services/fund.service';
import { isListedVenue, LISTING_LABELS, LISTING_VENUES, PROVIDERS } from '../types/fund.types';
import { toFundForm, toFundPayload } from '../utils/fundForm';

const loadUsers = () => listFundUsers();

export interface FundFormModalProps {
  /** O fundo em edição; ausente = novo fundo. */
  fund?: FundDetail;
  /** O Novo fundo já preenchido (vindo de um fundo em estruturação de Oportunidades). */
  initial?: FundForm;
  /** O fundo em estruturação de onde o novo fundo vem: ele passa a apontar para o fundo. */
  structuringId?: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}

/**
 * Novo fundo ou edição da ficha: identificação, prestadores, taxas e prazos. Na edição só vai
 * para a API o que mudou. A gestora que veio de um arquivo pode ser confirmada sem mudar: ela
 * deixa de ser palpite.
 */
export function FundFormModal({
  fund,
  initial,
  structuringId,
  onClose,
  onSaved,
}: FundFormModalProps) {
  const [form, setForm] = useState<FundForm>(() => initial ?? toFundForm(fund));
  const [singleClass, setSingleClass] = useState(true);
  const [confirmManager, setConfirmManager] = useState(false);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const set = (change: Partial<FundForm>) => setForm((current) => ({ ...current, ...change }));
  const usersRemote = useRemote('usuarios', loadUsers);
  const users = usersRemote?.status === 'ready' ? usersRemote.data : [];
  const managerIsGuess =
    Boolean(fund?.gestora?.cnpj) && fund?.fontes_dos_campos.manager?.fonte !== 'manual';

  const submit = async () => {
    const parsed = fundFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    const payload = toFundPayload(parsed.data, fund);
    if (fund && confirmManager && !payload.gestora) payload.confirmar = ['manager'];
    if (fund && Object.keys(payload).length === 0) {
      setState({ busy: false, error: 'Nada mudou.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      if (fund) {
        await updateFund(fund.id, payload);
        onSaved(fund.id);
      } else {
        onSaved(
          await createFund(
            parsed.data.cnpj,
            { ...payload, nome: parsed.data.nome },
            singleClass,
            structuringId
          )
        );
      }
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O fundo não foi salvo.',
      });
    }
  };

  return (
    <Modal
      title={fund ? 'Editar fundo' : 'Novo fundo'}
      subtitle={
        fund
          ? `CNPJ ${formatCnpj(fund.cnpj) ?? fund.cnpj}. A versão anterior fica no histórico.`
          : structuringId
            ? 'Preenchido com o fundo em estruturação de Oportunidades. Digite o CNPJ e confira.'
            : 'O fundo é o CNPJ; as classes são a unidade da carteira.'
      }
      open
      onClose={onClose}
      className="max-w-3xl"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Salvando…' : fund ? 'Salvar' : 'Criar fundo'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4" aria-label="Identificação">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fund ? null : (
              <Field label="CNPJ" hint="Só os números ou com pontuação.">
                <TextInput
                  className="tnum"
                  value={form.cnpj}
                  onChange={(event) => set({ cnpj: event.target.value })}
                />
              </Field>
            )}
            <Field label="Nome" className={fund ? 'sm:col-span-2' : undefined}>
              <TextInput
                value={form.nome}
                onChange={(event) => set({ nome: event.target.value })}
              />
            </Field>
            <Field label="Tipo ANBIMA" hint="O código do leiaute: 1353, 374, 348, 331.">
              <TextInput
                className="tnum"
                value={form.tipo_anbima}
                onChange={(event) => set({ tipo_anbima: event.target.value })}
              />
            </Field>
            <Field label="Condomínio">
              <Select
                value={form.condominio}
                onChange={(event) => set({ condominio: event.target.value })}
              >
                <option value="">Não informado</option>
                <option value="aberto">Aberto</option>
                <option value="fechado">Fechado</option>
              </Select>
            </Field>
            <Field label="Listagem" hint="Onde o fundo é listado.">
              <Select
                value={form.listagem}
                onChange={(event) => set({ listagem: event.target.value })}
              >
                <option value="">Não informada</option>
                {LISTING_VENUES.map((venue) => (
                  <option key={venue} value={venue}>
                    {LISTING_LABELS[venue]}
                  </option>
                ))}
              </Select>
            </Field>
            {isListedVenue(form.listagem) ? (
              <Field label="Ticker">
                <TextInput
                  className="tnum"
                  value={form.ticker}
                  onChange={(event) => set({ ticker: event.target.value })}
                />
              </Field>
            ) : null}
            <Field label="Gestor (usuário)" hint="Quem, no sistema, é o gestor do fundo.">
              <Select
                value={form.gestor_usuario_id}
                onChange={(event) => set({ gestor_usuario_id: event.target.value })}
              >
                <option value="">Nenhum</option>
                {/* O gestor atual segue na lista mesmo se o usuário deixar de ser escolhível. */}
                {fund?.gestor_usuario && !users.some((u) => u.id === fund.gestor_usuario?.id) ? (
                  <option value={fund.gestor_usuario.id}>{fund.gestor_usuario.nome}</option>
                ) : null}
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.nome}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {fund ? null : (
            <label className="flex items-center gap-2 text-body-md text-ink">
              <input
                type="checkbox"
                checked={singleClass}
                onChange={(event) => setSingleClass(event.target.checked)}
              />
              Fundo de classe única (cria a classe junto). Desmarque para criar as classes com
              senioridade depois.
            </label>
          )}
        </section>

        <section className="flex flex-col gap-3" aria-label="Prestadores">
          <h3 className="text-heading-md text-ink-heading">Prestadores</h3>
          {PROVIDERS.map(({ key, label }) => (
            <div key={key} className="grid grid-cols-1 gap-3 sm:grid-cols-[14rem_1fr]">
              <Field label={`${label} (CNPJ)`}>
                <TextInput
                  className="tnum"
                  value={form[key].cnpj}
                  onChange={(event) => set({ [key]: { ...form[key], cnpj: event.target.value } })}
                />
              </Field>
              <Field label={`${label} (nome)`}>
                <TextInput
                  value={form[key].nome}
                  onChange={(event) => set({ [key]: { ...form[key], nome: event.target.value } })}
                />
              </Field>
            </div>
          ))}
          {managerIsGuess ? (
            <label className="flex items-center gap-2 text-body-md text-ink">
              <input
                type="checkbox"
                checked={confirmManager}
                onChange={(event) => setConfirmManager(event.target.checked)}
              />
              Conferi a gestora: é esta mesma.
            </label>
          ) : null}
        </section>

        <section className="flex flex-col gap-3" aria-label="Taxas">
          <h3 className="text-heading-md text-ink-heading">Taxas, em % ao ano</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Gestão">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.taxa_gestao}
                onChange={(event) => set({ taxa_gestao: event.target.value })}
              />
            </Field>
            <Field label="Administração">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.taxa_administracao}
                onChange={(event) => set({ taxa_administracao: event.target.value })}
              />
            </Field>
            <Field label="Custódia">
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={form.taxa_custodia}
                onChange={(event) => set({ taxa_custodia: event.target.value })}
              />
            </Field>
          </div>
        </section>

        <section className="flex flex-col gap-3" aria-label="Prazos">
          <h3 className="text-heading-md text-ink-heading">Prazos, em dias depois do pedido</h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Aplicação: cotização">
              <TextInput
                className="tnum"
                inputMode="numeric"
                value={form.aplicacao_cotizacao}
                onChange={(event) => set({ aplicacao_cotizacao: event.target.value })}
              />
            </Field>
            <Field label="Aplicação: liquidação">
              <TextInput
                className="tnum"
                inputMode="numeric"
                value={form.aplicacao_liquidacao}
                onChange={(event) => set({ aplicacao_liquidacao: event.target.value })}
              />
            </Field>
            <Field label="Resgate: cotização">
              <TextInput
                className="tnum"
                inputMode="numeric"
                value={form.resgate_cotizacao}
                onChange={(event) => set({ resgate_cotizacao: event.target.value })}
              />
            </Field>
            <Field label="Resgate: liquidação">
              <TextInput
                className="tnum"
                inputMode="numeric"
                value={form.resgate_liquidacao}
                onChange={(event) => set({ resgate_liquidacao: event.target.value })}
              />
            </Field>
          </div>
          <Field label="Os prazos contam em" className="sm:w-56">
            <Select
              value={form.contagem}
              onChange={(event) => set({ contagem: event.target.value })}
            >
              <option value="">Não informado</option>
              <option value="uteis">Dias úteis</option>
              <option value="corridos">Dias corridos</option>
            </Select>
          </Field>
        </section>

        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
