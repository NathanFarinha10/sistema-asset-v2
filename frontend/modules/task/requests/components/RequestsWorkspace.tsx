'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import {
  newRequestSchema,
  type NewRequestForm,
  type RequestOptions,
  type RequestView,
  type ServiceRequest,
} from '../schemas/requests.schemas';
import {
  closeRequest,
  convertRequest,
  createRequest,
  getRequestOptions,
  listRequests,
  triageRequest,
} from '../services/requests.service';

const load = (key: string) => listRequests(key.split('#')[0] as RequestView);
const loadOptions = () => getRequestOptions();

const EMPTY: NewRequestForm = {
  titulo: '',
  descricao: '',
  solicitante_tipo: 'interno',
  solicitante_nome: '',
  canal: 'email',
  fundo_id: '',
  recebida_em: '',
  prazo: '',
};

type Busy = { busy: boolean; error: string | null };
const IDLE: Busy = { busy: false, error: null };
const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

function NewRequestModal({
  options,
  onClose,
  onCreated,
}: {
  options: RequestOptions;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState<NewRequestForm>(EMPTY);
  const [state, setState] = useState<Busy>(IDLE);
  const set = (change: Partial<NewRequestForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const internal = form.solicitante_tipo === 'interno';

  const submit = async () => {
    const parsed = newRequestSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (!internal && !parsed.data.solicitante_nome) {
      setState({ busy: false, error: 'Diga quem pediu.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await createRequest(parsed.data);
      onCreated();
    } catch (error) {
      setState({ busy: false, error: messageOf(error, 'A solicitação não foi registrada.') });
    }
  };

  return (
    <Modal
      title="Nova solicitação"
      subtitle="Registre o pedido como chegou; a triagem escolhe a área."
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Registrando…' : 'Registrar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="O que foi pedido">
          <TextInput
            value={form.titulo}
            onChange={(event) => set({ titulo: event.target.value })}
          />
        </Field>
        <Field label="Detalhes">
          <TextArea
            rows={3}
            value={form.descricao}
            onChange={(event) => set({ descricao: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Quem pediu">
            <Select
              value={form.solicitante_tipo}
              onChange={(event) => set({ solicitante_tipo: event.target.value })}
            >
              {options.solicitantes.map((o) => (
                <option key={o.codigo} value={o.codigo}>
                  {o.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Nome"
            hint={internal ? 'Em branco, o pedido fica em seu nome.' : 'Pessoa ou instituição.'}
          >
            <TextInput
              value={form.solicitante_nome}
              onChange={(event) => set({ solicitante_nome: event.target.value })}
            />
          </Field>
          <Field label="Canal">
            <Select value={form.canal} onChange={(event) => set({ canal: event.target.value })}>
              {options.canais.map((o) => (
                <option key={o.codigo} value={o.codigo}>
                  {o.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fundo" hint="Opcional.">
            <Select
              value={form.fundo_id}
              onChange={(event) => set({ fundo_id: event.target.value })}
            >
              <option value="">Nenhum fundo</option>
              {options.fundos.map((fund) => (
                <option key={fund.id} value={fund.id}>
                  {fund.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Recebida em" hint="Em branco, hoje.">
            <DateInput
              value={form.recebida_em}
              onChange={(event) => set({ recebida_em: event.target.value })}
            />
          </Field>
          <Field label="Prazo" hint="Opcional.">
            <DateInput
              value={form.prazo}
              onChange={(event) => set({ prazo: event.target.value })}
            />
          </Field>
        </div>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function RequestPanel({
  request,
  options,
  canManage,
  onClose,
  onChanged,
}: {
  request: ServiceRequest;
  options: RequestOptions | null;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [area, setArea] = useState(request.area ?? '');
  const [answer, setAnswer] = useState('');
  const [state, setState] = useState<Busy>(IDLE);
  const open = request.situacao !== 'atendida' && request.situacao !== 'recusada';

  const run = async (action: () => Promise<void>) => {
    setState({ busy: true, error: null });
    try {
      await action();
      setState(IDLE);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: messageOf(error, 'A ação falhou.') });
    }
  };
  const close = (outcome: 'atendida' | 'recusada') => {
    if (!answer.trim()) {
      setState({
        busy: false,
        error:
          outcome === 'recusada'
            ? 'Diga por que a solicitação foi recusada.'
            : 'Registre a resposta dada a quem pediu.',
      });
      return;
    }
    void run(() => closeRequest(request.id, outcome, answer.trim()));
  };

  return (
    <SidePanel
      title={request.titulo}
      open
      onClose={onClose}
      footer={
        open && canManage ? (
          <div className="flex flex-col gap-3">
            {!request.tarefa ? (
              <div className="flex items-end gap-2">
                <Field label="Área que atende" className="min-w-0 flex-1">
                  <Select value={area} onChange={(event) => setArea(event.target.value)}>
                    <option value="">Escolha a área</option>
                    {(options?.areas ?? []).map((a) => (
                      <option key={a.area} value={a.area}>
                        {a.nome}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  disabled={state.busy || !area || area === request.area}
                  onClick={() => void run(() => triageRequest(request.id, area))}
                >
                  Triar
                </Button>
                <Button
                  variant="primary"
                  disabled={state.busy || !request.area || area !== request.area}
                  onClick={() => void run(() => convertRequest(request.id))}
                >
                  Converter em tarefa
                </Button>
              </div>
            ) : null}
            <Field
              label="Resposta"
              hint="A resposta dada a quem pediu, ou o motivo da recusa. Fica no registro."
            >
              <TextArea
                rows={2}
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
              />
            </Field>
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button disabled={state.busy} onClick={() => close('recusada')}>
                Recusar
              </Button>
              <Button
                variant={request.tarefa ? 'primary' : 'secondary'}
                disabled={state.busy}
                onClick={() => close('atendida')}
              >
                Encerrar como atendida
              </Button>
            </div>
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="O pedido">
          <FactList
            items={[
              ['Quem pediu', `${request.solicitante_nome} (${request.solicitante_tipo_nome})`],
              ['Canal', request.canal_nome],
              ['Fundo', request.fundo_nome],
              [
                'Recebida em',
                <span key="r" className="tnum">
                  {formatDate(request.recebida_em)}
                </span>,
              ],
              [
                'Prazo',
                request.prazo ? (
                  <span key="p" className={request.atrasada ? 'tnum text-overdue' : 'tnum'}>
                    {formatDate(request.prazo)}
                    {request.atrasada ? ' · atrasada' : ''}
                  </span>
                ) : null,
              ],
              ['Registrada por', request.registrada_por],
            ]}
          />
          {request.descricao ? (
            <p className="text-body-md whitespace-pre-line text-ink-secondary">
              {request.descricao}
            </p>
          ) : null}
        </PanelSection>
        <PanelSection title="O atendimento">
          <FactList
            items={[
              ['Situação', request.situacao_nome],
              ['Área', request.area_nome],
              [
                'Tarefa',
                request.tarefa ? (
                  <Link
                    key="t"
                    className="text-primary underline-offset-2 hover:underline"
                    href={`/atividades/filas?visao=abertos&area=${request.area ?? ''}&item=${request.tarefa.id}`}
                  >
                    {request.tarefa.situacao ?? 'aberta'}
                    {request.tarefa.responsavel ? ` · ${request.tarefa.responsavel}` : ''}
                  </Link>
                ) : null,
              ],
              ['Resposta', request.resposta],
              ['Encerrada por', request.encerrada_por],
            ]}
          />
          {open && request.tarefa?.fechada ? (
            <p role="status" className="text-body-md text-ink-secondary">
              A tarefa já foi fechada. Falta encerrar a solicitação com a resposta.
            </p>
          ) : null}
        </PanelSection>
      </div>
    </SidePanel>
  );
}

export interface RequestsWorkspaceProps {
  /** Triar, converter em tarefa e encerrar (`gerir_solicitacoes`). Registrar, qualquer um. */
  canManage: boolean;
}

/**
 * Atividades › Solicitações: o que outras áreas e pessoas de fora pediram, com a triagem, a
 * tarefa que o pedido gerou e a resposta.
 */
export function RequestsWorkspace({ canManage }: RequestsWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const view: RequestView = params.get('visao') === 'encerradas' ? 'encerradas' : 'abertas';
  const selectedId = params.get('solicitacao');
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${view}#${version}`, load);
  const options = useRemote('opcoes', loadOptions);

  const go = (change: { view?: RequestView; id?: string | null }) => {
    const next = new URLSearchParams(params.toString());
    if (change.view) {
      if (change.view === 'abertas') next.delete('visao');
      else next.set('visao', change.view);
    }
    if (change.id !== undefined) {
      if (change.id) next.set('solicitacao', change.id);
      else next.delete('solicitacao');
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const rows = remote?.status === 'ready' ? remote.data : null;
  const selected = rows?.find((r) => r.id === selectedId) ?? null;
  const ready = options?.status === 'ready' ? options.data : null;

  return (
    <section className="flex flex-col gap-4" aria-label="Solicitações">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<RequestView>
          label="Mostrar"
          value={view}
          onChange={(next) => go({ view: next, id: null })}
          options={[
            { id: 'abertas', label: 'Abertas', count: null },
            { id: 'encerradas', label: 'Encerradas', count: null },
          ]}
        />
        <Button variant="primary" disabled={!ready} onClick={() => setCreating(true)}>
          Nova solicitação
        </Button>
      </div>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={view === 'abertas' ? 'Nenhuma solicitação aberta' : 'Nada encerrado'}>
            {view === 'abertas'
              ? 'Registre aqui o pedido de outra área, do administrador, do auditor ou de um cotista.'
              : 'As solicitações atendidas e recusadas aparecem aqui, com a resposta.'}
          </EmptyState>
        ) : (
          <DataTable
            caption="Solicitações"
            rows={rows}
            getRowKey={(row) => row.id}
            selectedKey={selectedId ?? undefined}
            onRowClick={(row) => go({ id: row.id })}
            columns={[
              {
                key: 'pedido',
                header: 'Pedido',
                render: (row) => (
                  <span className="flex flex-col">
                    <span className="text-ink">{row.titulo}</span>
                    <span className="text-caption text-ink-mute">
                      {row.solicitante_nome} · {row.solicitante_tipo_nome}
                      {row.fundo_nome ? ` · ${row.fundo_nome}` : ''}
                    </span>
                  </span>
                ),
              },
              {
                key: 'recebida',
                header: 'Recebida',
                numeric: true,
                render: (row) => formatDate(row.recebida_em),
              },
              {
                key: 'prazo',
                header: 'Prazo',
                numeric: true,
                render: (row) =>
                  row.prazo ? (
                    <span className={row.atrasada ? 'text-overdue' : undefined}>
                      {formatDate(row.prazo)}
                      {row.atrasada ? ' · atrasada' : ''}
                    </span>
                  ) : null,
              },
              { key: 'area', header: 'Área', render: (row) => row.area_nome },
              {
                key: 'tarefa',
                header: 'Tarefa',
                render: (row) =>
                  row.tarefa
                    ? [row.tarefa.situacao, row.tarefa.responsavel].filter(Boolean).join(' · ')
                    : null,
              },
              { key: 'situacao', header: 'Situação', render: (row) => row.situacao_nome },
            ]}
          />
        )
      ) : null}
      {selected ? (
        <RequestPanel
          key={`${selected.id}|${selected.situacao}|${selected.area ?? ''}`}
          request={selected}
          options={ready}
          canManage={canManage}
          onClose={() => go({ id: null })}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
      {creating && ready ? (
        <NewRequestModal
          options={ready}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </section>
  );
}
