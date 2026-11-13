'use client';

import Link from 'next/link';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { Breach } from '../schemas/compliance.schemas';
import { getOverview, listBreaches } from '../services/compliance.service';
import { formatLimit, formatPct, sealFor, sortBreaches } from '../utils/compliance';

import { BaseDetail } from './BaseDetail';
import { BreachPanel } from './BreachPanel';
import { ToneBadge } from './ToneBadge';

const CONTROL_ROUTE = '/operacao/controle/enquadramento';

const loadOverview = () => getOverview();

/** A chave leva o fundo e a versão: `<fundo>#<n>`. */
const loadFundBreaches = (key: string) =>
  listBreaches(new URLSearchParams({ fundo_id: key.split('#')[0] ?? '' }));

type Show = 'ativos' | 'resolvido';

const SHOW_OPTIONS: { id: Show; label: string }[] = [
  { id: 'ativos', label: 'Abertos e com exceção' },
  { id: 'resolvido', label: 'Resolvidos' },
];

function BreachesTable({
  fundId,
  version,
  seal,
  onOpen,
  selectedId,
}: {
  fundId: string;
  version: number;
  seal: DataStatus;
  onOpen: (id: string) => void;
  selectedId: string;
}) {
  const [show, setShow] = useState<Show>('ativos');
  const remote = useRemote(`${fundId}#${version}`, loadFundBreaches);
  const rows =
    remote?.status === 'ready'
      ? remote.data.filter((row) =>
          show === 'resolvido' ? row.situacao === 'resolvido' : row.situacao !== 'resolvido'
        )
      : null;

  return (
    <section aria-label="Rompimentos do fundo" className="flex flex-col gap-4">
      <h3 className="text-heading-md text-ink-heading">Rompimentos</h3>
      <FilterChips<Show>
        label="Situação do rompimento"
        value={show}
        onChange={setShow}
        options={SHOW_OPTIONS}
      />

      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {!rows && remote?.status !== 'error' ? <LoadingSkeleton variant="table" rows={4} /> : null}
      {rows && rows.length === 0 ? (
        show === 'resolvido' ? (
          <EmptyState title="Nenhum rompimento resolvido">
            Este fundo não tem rompimento resolvido gravado.
          </EmptyState>
        ) : (
          <EmptyState title="Nenhum rompimento aberto">
            Nenhuma regra está fora do limite na última avaliação deste fundo.
          </EmptyState>
        )
      ) : null}
      {rows && rows.length > 0 ? (
        <DataTable<Breach>
          caption="Rompimentos de regras de enquadramento do fundo"
          rows={sortBreaches(rows)}
          getRowKey={(row) => row.id}
          selectedKey={selectedId}
          onRowClick={(row) => onOpen(row.id)}
          columns={[
            { key: 'classe', header: 'Classe', render: (row) => row.classe ?? 'Fundo inteiro' },
            { key: 'regra', header: 'Regra', render: (row) => row.regra },
            { key: 'fonte', header: 'Fonte', render: (row) => row.fonte_nome },
            {
              key: 'limite',
              header: 'Limite',
              numeric: true,
              render: (row) => formatLimit(row.direcao, row.limite),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {formatPct(row.valor)}
                  <StatusSeal status={seal} compact />
                </span>
              ),
            },
            {
              key: 'desde',
              header: 'Fora desde',
              numeric: true,
              render: (row) => formatDate(row.desde),
            },
            {
              key: 'situacao',
              header: 'Situação',
              render: (row) => (
                <span className="flex flex-wrap items-center gap-2">
                  {row.situacao_nome}
                  {row.pedido_de_excecao_id ? <Pill tone="gold">aguardando aprovação</Pill> : null}
                </span>
              ),
            },
            {
              key: 'severidade',
              header: 'Severidade',
              render: (row) => (
                <ToneBadge tone={row.severidade === 'bloqueante' ? 'blocking' : 'alert'}>
                  {row.severidade}
                </ToneBadge>
              ),
            },
          ]}
        />
      ) : null}
    </section>
  );
}

export interface FundCompliancePanelProps {
  fundId: string;
  /** Pedir exceção a um rompimento (`gerir_enquadramento`). */
  canWrite: boolean;
}

/**
 * O enquadramento de um fundo na página dele (Fundo › Risco › Enquadramento): as bases do
 * fundo com a última avaliação gravada e os rompimentos. Avaliar e cadastrar regras ficam
 * em Operação › Controle › Enquadramento.
 */
export function FundCompliancePanel({ fundId, canWrite }: FundCompliancePanelProps) {
  const [version, setVersion] = useState(0);
  const [breachId, setBreachId] = useState('');
  const remote = useRemote('overview', loadOverview);

  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return <LoadingSkeleton variant="table" rows={6} />;

  const overview = remote.data;
  const bases = overview.linhas.filter((row) => row.fundo_id === fundId);
  const evaluated = bases.filter((row) => row.ultima_execucao);

  if (evaluated.length === 0) {
    return (
      <EmptyState
        title="Sem avaliação de enquadramento"
        action={
          <Link
            href={CONTROL_ROUTE}
            className="text-body-md text-primary underline-offset-2 hover:underline"
          >
            Abrir Operação › Controle › Enquadramento
          </Link>
        }
      >
        Este fundo ainda não tem base avaliada. Avalie em Operação › Controle › Enquadramento.
      </EmptyState>
    );
  }

  const metric = overview.metricas.find((item) => item.id === 'regras_fora_do_limite');
  const seal = (metric ? sealFor(metric.selo) : null) ?? 'managerial';

  return (
    <div className="flex flex-col gap-6">
      {evaluated.map((row) => (
        <BaseDetail key={row.base_id} row={row} seal={seal} />
      ))}

      <BreachesTable
        fundId={fundId}
        version={version}
        seal={seal}
        selectedId={breachId}
        onOpen={setBreachId}
      />

      <p className="text-caption text-ink-mute">
        <Link href={CONTROL_ROUTE} className="text-primary underline-offset-2 hover:underline">
          Ver em Operação › Controle › Enquadramento
        </Link>
      </p>

      {breachId ? (
        <BreachPanel
          key={breachId}
          id={breachId}
          canWrite={canWrite}
          seal={seal}
          onClose={() => setBreachId('')}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
    </div>
  );
}
