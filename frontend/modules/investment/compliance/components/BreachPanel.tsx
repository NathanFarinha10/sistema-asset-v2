'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, TextArea } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import { exceptionFormSchema, type BreachEvent } from '../schemas/compliance.schemas';
import { getBreach, requestException } from '../services/compliance.service';
import {
  baseLabel,
  breachEventLabel,
  formatInstant,
  formatLimit,
  formatPct,
  isFutureDate,
  readBreachDetails,
} from '../utils/compliance';

const APPROVALS_ROUTE = '/atividades/aprovacoes';

/** A chave leva o id e a versão: `<id>#<n>`. */
const loadBreach = (key: string) => getBreach(key.split('#')[0]);

function Figure({
  title,
  seal,
  children,
}: {
  title: string;
  seal?: DataStatus;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-hairline p-3">
      <span className="micro-cap text-ink-mute">{title}</span>
      <span className="tnum text-heading-md text-ink-heading">{children}</span>
      {seal ? (
        <span>
          <StatusSeal status={seal} />
        </span>
      ) : null}
    </div>
  );
}

function HistoryItem({ event }: { event: BreachEvent }) {
  return (
    <li className="flex flex-col text-body-md">
      <span className="text-ink">{breachEventLabel(event.tipo)}</span>
      {event.nota ? <span className="text-caption text-ink-secondary">{event.nota}</span> : null}
      <span className="text-caption text-ink-mute">
        {event.por ?? 'Sistema'} · <span className="tnum">{formatInstant(event.em)}</span>
      </span>
    </li>
  );
}

function ApprovalsLink({ children }: { children: ReactNode }) {
  return (
    <Link
      href={APPROVALS_ROUTE}
      className="text-body-md text-primary underline-offset-2 hover:underline"
    >
      {children}
    </Link>
  );
}

interface ExceptionFormProps {
  breachId: string;
  onSent: () => void;
}

function ExceptionForm({ breachId, onSent }: ExceptionFormProps) {
  const [form, setForm] = useState({ motivo: '', valida_ate: '' });
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const submit = async () => {
    const parsed = exceptionFormSchema.safeParse(form);
    if (!parsed.success) {
      setState({ busy: false, error: parsed.error.issues[0]?.message ?? 'Confira os campos.' });
      return;
    }
    if (!isFutureDate(parsed.data.valida_ate, todayIso())) {
      setState({ busy: false, error: 'A exceção precisa valer até uma data futura.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await requestException(breachId, parsed.data);
      setState({ busy: false, error: null });
      onSent();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'O pedido de exceção não foi enviado.',
      });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-md text-ink-mute">
        A exceção é um pedido: outra pessoa aprova em Atividades › Aprovações, e quem pede não
        aprova. Enquanto ela valer, o rompimento fica com exceção; depois do prazo, volta a abrir.
      </p>
      <Field label="Motivo" hint="Pelo menos 10 caracteres.">
        <TextArea
          value={form.motivo}
          onChange={(event) => setForm((f) => ({ ...f, motivo: event.target.value }))}
        />
      </Field>
      <Field label="Válida até" hint="Uma data futura.">
        <DateInput
          value={form.valida_ate}
          onChange={(event) => setForm((f) => ({ ...f, valida_ate: event.target.value }))}
        />
      </Field>
      {state.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {state.error}
        </p>
      ) : null}
      <div>
        <Button variant="secondary" disabled={state.busy} onClick={() => void submit()}>
          {state.busy ? 'Enviando…' : 'Pedir exceção'}
        </Button>
      </div>
    </div>
  );
}

export interface BreachPanelProps {
  id: string;
  canWrite: boolean;
  seal: DataStatus;
  onClose: () => void;
  /** O rompimento mudou: a lista e as contagens recarregam. */
  onChanged: () => void;
}

/** O rompimento aberto sobre a lista: números, composição, cláusula, exceção e histórico. */
export function BreachPanel({ id, canWrite, seal, onClose, onChanged }: BreachPanelProps) {
  const [version, setVersion] = useState(0);
  const [sent, setSent] = useState(false);
  const remote = useRemote(`${id}#${version}`, loadBreach);
  const breach = useLastReady(remote);

  const details = readBreachDetails(breach?.detalhes);
  const pending = Boolean(breach?.pedido_de_excecao_id);

  const handleSent = () => {
    setSent(true);
    setVersion((v) => v + 1);
    onChanged();
  };

  return (
    <SidePanel title={breach ? breach.regra : 'Rompimento'} open onClose={onClose}>
      <div className="flex flex-col gap-8">
        {!breach && remote?.status === 'loading' ? (
          <LoadingSkeleton variant="table" rows={5} />
        ) : null}
        {remote?.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}

        {breach ? (
          <>
            <PanelSection title="Valor × limite">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Figure title="Valor medido" seal={seal}>
                  {formatPct(breach.valor)}
                </Figure>
                <Figure title="Limite">{formatLimit(breach.direcao, breach.limite)}</Figure>
              </div>
              <p className="text-caption text-ink-mute">
                Valores em % do PL, lidos da avaliação gravada.
              </p>
            </PanelSection>

            <PanelSection title="Fatos">
              <FactList
                items={[
                  ['Fundo › classe', baseLabel(breach.fundo, breach.classe)],
                  ['Tipo', breach.tipo_nome],
                  ['Fonte', breach.fonte_nome],
                  ['Severidade', breach.severidade],
                  ['Situação', breach.situacao_nome],
                  [
                    'Fora desde',
                    <span key="d" className="tnum">
                      {formatDate(breach.desde)}
                    </span>,
                  ],
                  [
                    'Última vez',
                    <span key="a" className="tnum">
                      {formatDate(breach.ate)}
                    </span>,
                  ],
                  [
                    'Aberto em',
                    <span key="o" className="tnum">
                      {formatInstant(breach.aberto_em)}
                    </span>,
                  ],
                  [
                    'Fechado em',
                    breach.fechado_em ? (
                      <span key="f" className="tnum">
                        {formatInstant(breach.fechado_em)}
                        {breach.fechado_por ? ` · ${breach.fechado_por}` : ''}
                      </span>
                    ) : null,
                  ],
                  ['Nota do fechamento', breach.nota_do_fechamento],
                ]}
              />
            </PanelSection>

            <PanelSection title="Cláusula">
              {details.clause ? <p className="text-body-md text-ink">{details.clause}</p> : null}
              {details.model ? <Pill tone="gold">modelo · origem a confirmar</Pill> : null}
              {!details.clause && !details.model ? (
                <p className="text-body-md text-ink-mute">Sem cláusula registrada.</p>
              ) : null}
            </PanelSection>

            {details.composition.length > 0 ? (
              <PanelSection title="Composição">
                {details.securitizer ? (
                  <p className="text-caption text-ink-mute">
                    O emissor medido é a securitizadora, não o devedor.
                  </p>
                ) : null}
                <DataTable
                  caption="Composição do valor medido"
                  rows={details.composition}
                  getRowKey={(item) => item.label}
                  maxHeight={280}
                  columns={[
                    { key: 'nome', header: 'Nome', render: (item) => item.label },
                    {
                      key: 'valor',
                      header: 'Valor',
                      numeric: true,
                      render: (item) => formatCurrency(item.value),
                    },
                    {
                      key: 'pct',
                      header: '% do PL',
                      numeric: true,
                      render: (item) => formatPct(item.pct),
                    },
                  ]}
                />
              </PanelSection>
            ) : null}

            {breach.excecao_ate || breach.excecao_motivo || breach.excecao_pedida_por ? (
              <PanelSection title="Exceção">
                <FactList
                  items={[
                    [
                      'Vale até',
                      breach.excecao_ate ? (
                        <span key="e" className="tnum">
                          {formatDate(breach.excecao_ate)}
                        </span>
                      ) : null,
                    ],
                    ['Motivo', breach.excecao_motivo],
                    ['Pedida por', breach.excecao_pedida_por],
                  ]}
                />
              </PanelSection>
            ) : null}

            {sent ? (
              <div role="status" className="flex flex-col gap-1 text-body-md text-success">
                <p>Pedido enviado para aprovação: outra pessoa precisa aprovar.</p>
                <ApprovalsLink>Abrir Aprovações</ApprovalsLink>
              </div>
            ) : null}

            {pending ? (
              <PanelSection title="Pedido de exceção">
                <div className="flex flex-wrap items-center gap-3">
                  <Pill tone="gold">aguardando aprovação</Pill>
                  <ApprovalsLink>Abrir Aprovações</ApprovalsLink>
                </div>
              </PanelSection>
            ) : null}

            {canWrite && breach.situacao === 'aberto' && !pending ? (
              <PanelSection title="Pedir exceção">
                <ExceptionForm breachId={breach.id} onSent={handleSent} />
              </PanelSection>
            ) : null}

            <PanelSection title="Histórico">
              {breach.historico.length === 0 ? (
                <p className="text-body-md text-ink-mute">Nenhum evento registrado.</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {breach.historico.map((event, index) => (
                    <HistoryItem key={`${event.em}|${index}`} event={event} />
                  ))}
                </ol>
              )}
            </PanelSection>
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
