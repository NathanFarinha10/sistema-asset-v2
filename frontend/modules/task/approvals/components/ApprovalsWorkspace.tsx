'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import {
  effectSchema,
  itemsBeforeSchema,
  reversalBeforeSchema,
  type Approval,
  type ApprovalDecision,
  type ApprovalView,
} from '../schemas/approvals.schemas';
import { decideApproval, listApprovals } from '../services/approvals.service';

const load = (key: string) => listApprovals(key.split('#')[0] as ApprovalView);

const STATUS_LABELS: Record<Approval['situacao'], string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  devolvido: 'Devolvido',
  cancelado: 'Cancelado',
};

const VIEWS: ApprovalView[] = ['pendentes', 'meus', 'decididos'];

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** O antes e o depois do pedido. Cada tipo tem o seu formato; o desconhecido não aparece. */
function BeforeAfter({ approval }: { approval: Approval }) {
  const before = reversalBeforeSchema.safeParse(approval.antes);
  const items = itemsBeforeSchema.safeParse(approval.antes);
  const after = effectSchema.safeParse(approval.depois);
  if (!before.success && !items.success && !after.success) return null;
  return (
    <PanelSection title="Antes e depois">
      {items.success ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption text-ink-mute">Hoje</p>
          <FactList items={items.data.itens.map((item) => [item.rotulo, item.valor])} />
        </div>
      ) : null}
      {before.success ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption text-ink-mute">Hoje, no livro</p>
          <ul className="flex flex-col gap-2">
            {before.data.lancamentos.map((entry) => (
              <li key={entry.id} className="border-l-2 border-hairline pl-3 text-body-md text-ink">
                <span className="tnum">{formatDate(entry.data_operacao)}</span> · {entry.descricao}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {after.success ? (
        <div className="flex flex-col gap-1">
          <p className="text-caption text-ink-mute">Se aprovado</p>
          <p className="text-body-md text-ink">{after.data.efeito}</p>
        </div>
      ) : null}
    </PanelSection>
  );
}

function ApprovalPanel({
  approval,
  onClose,
  onDecided,
}: {
  approval: Approval;
  onClose: () => void;
  onDecided: () => void;
}) {
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const run = async (decision: ApprovalDecision) => {
    if (decision === 'devolver' && !note.trim()) {
      setState({ busy: false, error: 'Diga por que o pedido está sendo devolvido.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await decideApproval(approval.id, decision, note.trim() || null);
      setState({ busy: false, error: null });
      onDecided();
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A decisão não foi registrada.',
      });
    }
  };
  const { pode } = approval;
  const actionable = pode.aprovar || pode.devolver || pode.cancelar;

  return (
    <SidePanel
      title={`${approval.tipo_nome} · ${STATUS_LABELS[approval.situacao]}`}
      open
      onClose={onClose}
      footer={
        approval.situacao === 'pendente' ? (
          <div className="flex flex-col gap-3">
            {pode.porque_nao ? (
              <p role="status" className="text-body-md text-ink-secondary">
                {pode.porque_nao}
              </p>
            ) : null}
            {pode.aprovar || pode.devolver ? (
              <Field label="Observação" hint="Obrigatória para devolver; fica no pedido.">
                <TextArea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
            ) : null}
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
            {actionable ? (
              <div className="flex flex-wrap justify-end gap-2">
                {pode.cancelar ? (
                  <Button disabled={state.busy} onClick={() => void run('cancelar')}>
                    Cancelar o pedido
                  </Button>
                ) : null}
                {pode.devolver ? (
                  <Button disabled={state.busy} onClick={() => void run('devolver')}>
                    Devolver com motivo
                  </Button>
                ) : null}
                {pode.aprovar ? (
                  <Button
                    variant="primary"
                    disabled={state.busy}
                    onClick={() => void run('aprovar')}
                  >
                    {state.busy ? 'Aprovando…' : 'Aprovar'}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="O pedido">
          <FactList
            items={[
              ['Sobre', approval.assunto],
              ['Fundo', approval.fundo_nome],
              ['Motivo', approval.motivo],
              ['Pedido por', approval.pedido_por],
              ...(approval.designado_a
                ? ([['Direcionado a', approval.designado_a]] as [string, string][])
                : []),
              [
                'Pedido em',
                <span key="em" className="tnum">
                  {instant(approval.pedido_em)}
                </span>,
              ],
            ]}
          />
          {approval.onde_ver ? (
            <p className="text-body-md">
              <Link
                className="text-primary underline-offset-2 hover:underline"
                href={approval.onde_ver}
              >
                Abrir onde isto mora
              </Link>
            </p>
          ) : null}
        </PanelSection>
        <BeforeAfter approval={approval} />
        {approval.situacao !== 'pendente' ? (
          <PanelSection title="A decisão">
            <FactList
              items={[
                ['Situação', STATUS_LABELS[approval.situacao]],
                ['Por', approval.decidido_por],
                [
                  'Em',
                  approval.decidido_em ? (
                    <span key="em" className="tnum">
                      {instant(approval.decidido_em)}
                    </span>
                  ) : null,
                ],
                ['Observação', approval.observacao],
              ]}
            />
          </PanelSection>
        ) : null}
      </div>
    </SidePanel>
  );
}

/**
 * Atividades › Aprovações: o segundo olho. Quem pede nunca aprova o próprio pedido; aprovar
 * executa o que foi pedido (o estorno, no primeiro corte) e guarda quem aprovou.
 */
export function ApprovalsWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get('visao');
  const view: ApprovalView = VIEWS.find((v) => v === requested) ?? 'pendentes';
  const selectedId = params.get('pedido');
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${view}#${version}`, load);

  const go = (change: { view?: ApprovalView; id?: string | null }) => {
    const next = new URLSearchParams(params.toString());
    if (change.view) {
      if (change.view === 'pendentes') next.delete('visao');
      else next.set('visao', change.view);
    }
    if (change.id !== undefined) {
      if (change.id) next.set('pedido', change.id);
      else next.delete('pedido');
    }
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const data = remote?.status === 'ready' ? remote.data : null;
  const selected = data?.pedidos.find((p) => p.id === selectedId) ?? null;

  return (
    <section className="flex flex-col gap-4" aria-label="Aprovações">
      <FilterChips<ApprovalView>
        label="Mostrar"
        value={view}
        onChange={(next) => go({ view: next, id: null })}
        options={[
          { id: 'pendentes', label: 'Pendentes', count: data?.pendentes ?? null },
          { id: 'meus', label: 'Meus pedidos', count: null },
          { id: 'decididos', label: 'Decididos', count: null },
        ]}
      />
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={5} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {data ? (
        data.pedidos.length === 0 ? (
          <EmptyState title={view === 'pendentes' ? 'Nada Aguardando Aprovação' : 'Nada aqui'}>
            {view === 'pendentes' ? null : 'Nenhum pedido nesta visão.'}
          </EmptyState>
        ) : (
          <DataTable
            caption="Pedidos de aprovação"
            rows={data.pedidos}
            getRowKey={(row) => row.id}
            selectedKey={selectedId ?? undefined}
            onRowClick={(row) => go({ id: row.id })}
            columns={[
              {
                key: 'pedido',
                header: 'Pedido',
                render: (row) => (
                  <span className="flex flex-col">
                    <span className="text-ink">{row.assunto}</span>
                    <span className="text-caption text-ink-mute">
                      {row.tipo_nome}
                      {row.fundo_nome ? ` · ${row.fundo_nome}` : ''}
                    </span>
                  </span>
                ),
              },
              { key: 'motivo', header: 'Motivo', render: (row) => row.motivo },
              {
                key: 'por',
                header: 'Pedido por',
                render: (row) => (row.meu ? `${row.pedido_por ?? 'Você'} (você)` : row.pedido_por),
              },
              {
                key: 'em',
                header: 'Pedido em',
                numeric: true,
                render: (row) => instant(row.pedido_em),
              },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => STATUS_LABELS[row.situacao],
              },
            ]}
          />
        )
      ) : null}
      {selected ? (
        <ApprovalPanel
          key={selected.id}
          approval={selected}
          onClose={() => go({ id: null })}
          onDecided={() => {
            setVersion((v) => v + 1);
            go({ id: null });
          }}
        />
      ) : null}
    </section>
  );
}
