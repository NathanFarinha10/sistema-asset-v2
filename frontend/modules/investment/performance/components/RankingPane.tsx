'use client';

import Link from 'next/link';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatPercent } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { WindowId } from '../schemas/performance.schemas';
import { getRanking } from '../services/performance.service';
import {
  classLabel,
  eventsHref,
  isLagging,
  parseRankingKey,
  plural,
  rankClasses,
  rankingKey,
  referenceNotice,
  type RankRow,
} from '../utils/performance';

import { AlertPill, ProvisionalPill } from './AlertPill';
import { ComparisonCell, WindowReturn } from './Cells';

const loadRanking = (key: string) => getRanking(parseRankingKey(key));

export interface RankingPaneProps {
  asOf: string | null;
  version: number;
  windowId: WindowId;
  onWindow: (id: WindowId) => void;
  onOpen: (classId: string) => void;
}

/** O ranking das classes pelo retorno da janela escolhida. */
export function RankingPane({ asOf, version, windowId, onWindow, onOpen }: RankingPaneProps) {
  const remote = useRemote(rankingKey(asOf, version), loadRanking);
  const ranking = useLastReady(remote);

  if (!ranking && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!ranking) return <LoadingSkeleton variant="table" rows={8} />;

  const notice = referenceNotice(ranking.datas_de_referencia);
  const rows = rankClasses(ranking.classes, windowId);

  return (
    <div className="flex flex-col gap-4">
      {notice ? <PartialDataBanner>{notice}</PartialDataBanner> : null}
      <p className="text-body-md text-ink-secondary">
        Cota patrimonial (PL ÷ quantidade), ajustada pelos eventos registrados. Uma regra de janela
        para todas as telas.
      </p>

      <FilterChips<WindowId>
        label="Janela do ranking"
        value={windowId}
        onChange={onWindow}
        options={ranking.janelas.map((item) => ({ id: item.id, label: item.nome }))}
      />

      {ranking.classes.length === 0 ? (
        <EmptyState title="Nenhuma classe com série de cotas">
          O ranking aparece quando uma classe tem carteiras importadas.
        </EmptyState>
      ) : (
        <DataTable<RankRow>
          caption="Classes ordenadas pelo retorno da janela escolhida, do maior para o menor"
          rows={rows}
          getRowKey={(row) => row.cls.classe_id}
          onRowClick={(row) => onOpen(row.cls.classe_id)}
          maxHeight={640}
          columns={[
            {
              key: 'posicao',
              header: '#',
              numeric: true,
              render: (row) => row.position,
            },
            {
              key: 'classe',
              header: 'Fundo › classe',
              render: (row) => classLabel(row.cls.fundo, row.cls.classe),
            },
            {
              key: 'referencia',
              header: 'Até',
              numeric: true,
              render: (row) => (
                <span className="flex items-center justify-end gap-2">
                  {formatDate(row.cls.data_de_referencia)}
                  {isLagging(
                    row.cls.data_de_referencia,
                    ranking.datas_de_referencia,
                    row.cls.encerrada
                  ) ? (
                    <AlertPill title="A última carteira da classe está mais de 10 dias atrás da mais recente.">
                      defasada
                    </AlertPill>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'retorno',
              header: 'Retorno',
              numeric: true,
              render: (row) => (row.window ? <WindowReturn item={row.window} /> : null),
            },
            {
              key: 'benchmark',
              header: 'Benchmark',
              render: (row) =>
                row.cls.benchmark ? (
                  <span className="flex items-center gap-2">
                    {row.cls.benchmark.nome}
                    {row.cls.benchmark.provisorio ? <ProvisionalPill /> : null}
                  </span>
                ) : null,
            },
            {
              key: 'retorno-benchmark',
              header: 'No trecho',
              numeric: true,
              render: (row) => formatPercent(row.window?.comparacao?.benchmark, 2, true),
            },
            {
              key: 'leitura',
              header: 'Leitura',
              numeric: true,
              render: (row) =>
                row.window ? (
                  <ComparisonCell
                    benchmark={row.cls.benchmark}
                    comparison={row.window.comparacao}
                  />
                ) : null,
            },
            {
              key: 'alertas',
              header: 'Alertas',
              render: (row) => (
                <span className="flex flex-wrap gap-1">
                  {row.cls.candidatos_a_evento > 0 ? (
                    <Link
                      href={eventsHref(row.cls.classe_id)}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <AlertPill>
                        {plural(
                          row.cls.candidatos_a_evento,
                          'candidato a evento',
                          'candidatos a evento'
                        )}
                      </AlertPill>
                    </Link>
                  ) : null}
                  {row.cls.eventos_fora_do_ajuste > 0 ? (
                    <Link
                      href={eventsHref(row.cls.classe_id)}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <AlertPill>
                        {plural(
                          row.cls.eventos_fora_do_ajuste,
                          'evento fora do ajuste',
                          'eventos fora do ajuste'
                        )}
                      </AlertPill>
                    </Link>
                  ) : null}
                </span>
              ),
            },
          ]}
        />
      )}

      <aside
        aria-label="Definição das métricas"
        className="rounded-md border border-hairline px-4 py-3 text-caption text-ink-mute"
      >
        <p className="mb-2">
          Métricas do motor, versão <span className="tnum">{ranking.versao}</span>.
        </p>
        <dl className="flex flex-col gap-2">
          {ranking.metricas.map((metric) => (
            <div key={metric.id}>
              <dt className="font-medium text-ink-secondary">{metric.nome}</dt>
              <dd>{metric.definicao}</dd>
              <dd className="tnum">Fórmula: {metric.formula}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
