'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { Breach } from '../schemas/compliance.schemas';
import { getOverview, listBreaches, runAssessment } from '../services/compliance.service';
import { formatLimit, formatPct, runSummary, sealFor, sortBreaches } from '../utils/compliance';

import { BaseDetail } from './BaseDetail';
import { BreachPanel } from './BreachPanel';
import { RulesPane } from './RulesPane';
import { SettingsPane } from './SettingsPane';
import { ToneBadge } from './ToneBadge';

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

type Part = 'situacao' | 'regras' | 'configuracao';

const PART_OPTIONS: { id: Part; label: string }[] = [
  { id: 'situacao', label: 'Situação' },
  { id: 'regras', label: 'Regras' },
  { id: 'configuracao', label: 'Configuração' },
];

export interface FundCompliancePanelProps {
  fundId: string;
  /** A data de referência do contexto da URL (`?data=`), usada ao avaliar. Nulo = hoje. */
  asOf: string | null;
  /** Avaliar, cadastrar e encerrar regras, configurar e pedir exceção (`gerir_enquadramento`). */
  canWrite: boolean;
}

/**
 * O enquadramento de um fundo na página dele (Fundo › Risco › Enquadramento): a situação
 * (bases avaliadas e rompimentos), as regras do fundo e a base e o perfil em que ele é avaliado.
 */
export function FundCompliancePanel({ fundId, asOf, canWrite }: FundCompliancePanelProps) {
  const params = useSearchParams();
  const [version, setVersion] = useState(0);
  const [part, setPart] = useState<Part>('situacao');
  // O pedido de exceção abre o fundo já com o rompimento aberto (`?rompimento=`).
  const [breachId, setBreachId] = useState(() => params.get('rompimento') ?? '');
  const [run, setRun] = useState<{ busy: boolean; error: string | null; result: string | null }>({
    busy: false,
    error: null,
    result: null,
  });
  const remote = useRemote(`overview#${version}`, loadOverview);
  const overview = useLastReady(remote);

  const reload = () => setVersion((v) => v + 1);
  const assess = async () => {
    setRun({ busy: true, error: null, result: null });
    try {
      const result = await runAssessment(asOf, fundId);
      setRun({ busy: false, error: null, result: runSummary(result) });
      reload();
    } catch (error) {
      setRun({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A avaliação não rodou.',
      });
    }
  };

  if (!overview && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!overview) return <LoadingSkeleton variant="table" rows={6} />;

  const evaluated = overview.linhas.filter((row) => row.fundo_id === fundId && row.ultima_execucao);
  const metric = overview.metricas.find((item) => item.id === 'regras_fora_do_limite');
  const seal = (metric ? sealFor(metric.selo) : null) ?? 'managerial';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<Part> label="Mostrar" value={part} onChange={setPart} options={PART_OPTIONS} />
        {canWrite ? (
          <Button variant="primary" disabled={run.busy} onClick={() => void assess()}>
            {run.busy ? 'Avaliando…' : 'Avaliar agora'}
          </Button>
        ) : null}
      </div>
      {run.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {run.error}
        </p>
      ) : null}
      {run.result ? (
        <p role="status" className="tnum text-body-md text-success">
          {run.result}
        </p>
      ) : null}

      {part === 'situacao' ? (
        evaluated.length === 0 ? (
          <EmptyState title="Sem avaliação de enquadramento">
            Este fundo ainda não tem base avaliada.
          </EmptyState>
        ) : (
          <>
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
          </>
        )
      ) : null}
      {part === 'regras' ? (
        <RulesPane
          overview={overview}
          fundId={fundId}
          canWrite={canWrite}
          version={version}
          onChanged={reload}
        />
      ) : null}
      {part === 'configuracao' ? (
        <SettingsPane
          overview={overview}
          fundId={fundId}
          canWrite={canWrite}
          version={version}
          onChanged={reload}
        />
      ) : null}

      {breachId ? (
        <BreachPanel
          key={breachId}
          id={breachId}
          canWrite={canWrite}
          seal={seal}
          onClose={() => setBreachId('')}
          onChanged={reload}
        />
      ) : null}
    </div>
  );
}
