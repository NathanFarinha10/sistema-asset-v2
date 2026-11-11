'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { Holiday, ReferenceSeries } from '../schemas/references.schemas';
import { collectMarket } from '../services/market.service';
import { getCalendar, getReferences, withdrawHoliday } from '../services/references.service';
import {
  holidayOrigin,
  instant,
  labelOf,
  parseYear,
  PLACE_LABELS,
  pointDate,
  REFERENCE_VIEWS,
  SERIES_CATEGORY_LABELS,
  SERIES_TYPE_LABELS,
  sourceLabel,
  weekdayName,
  type ReferenceView,
} from '../utils/references';

import { NewHolidayModal } from './NewHolidayModal';
import { NewSeriesModal } from './NewSeriesModal';
import { SeriesPanel } from './SeriesPanel';

const loadReferences = () => getReferences();
/** A chave leva o ano e a versão: `<ano>#<n>`. */
const loadCalendar = (key: string) => getCalendar(Number(key.split('#')[0]));

const OVERDUE_TONE = 'bg-overdue-subdued text-overdue';

/** Valor mostrado na coluna "Último valor", com a unidade da série. */
const lastValue = (series: ReferenceSeries) =>
  series.ultimo ? `${formatNumber(series.ultimo.valor, 6)} ${series.unidade}` : null;

export interface MarketReferencesWorkspaceProps {
  /** Criar série, lançar feriado e pedir correção (`editar_cadastro`). */
  canEdit: boolean;
  /** Coletar o mercado agora (`coletar_mercado`). */
  canCollect: boolean;
}

/**
 * Cadastro › Índices, curvas e calendários: as séries de mercado e suas correções, a curva e o
 * Focus (só leitura), os calendários de feriados e as convenções de contagem.
 */
export function MarketReferencesWorkspace({ canEdit, canCollect }: MarketReferencesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const requested = params.get('visao');
  const view: ReferenceView = REFERENCE_VIEWS.find((v) => v === requested) ?? 'indices';
  const year = parseYear(params.get('ano'), new Date().getFullYear());
  const openId = params.get('serie');
  const [version, setVersion] = useState(0);
  const [creatingSeries, setCreatingSeries] = useState(false);
  const [creatingHoliday, setCreatingHoliday] = useState(false);
  const [collect, setCollect] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const [withdrawing, setWithdrawing] = useState<{ id: string | null; error: string | null }>({
    id: null,
    error: null,
  });

  const references = useRemote(`referencias#${version}`, loadReferences);
  const calendar = useRemote(view === 'calendarios' ? `${year}#${version}` : null, loadCalendar);

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };
  const reload = () => setVersion((v) => v + 1);

  const collectNow = async () => {
    setCollect({ busy: true, error: null });
    try {
      await collectMarket();
      setCollect({ busy: false, error: null });
      reload();
    } catch (error) {
      setCollect({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível coletar o mercado.',
      });
    }
  };

  const withdraw = async (holiday: Holiday) => {
    if (!holiday.id) return;
    if (withdrawing.id !== holiday.id) {
      setWithdrawing({ id: holiday.id, error: null });
      return;
    }
    try {
      await withdrawHoliday(holiday.id);
      setWithdrawing({ id: null, error: null });
      reload();
    } catch (error) {
      setWithdrawing({
        id: null,
        error: error instanceof Error ? error.message : 'O feriado não foi retirado.',
      });
    }
  };

  const data = references?.status === 'ready' ? references.data : null;
  const openSeries = data?.series.find((s) => s.id === openId) ?? null;
  const pendingRequests = data
    ? data.series.reduce((sum, series) => sum + series.pedidos_pendentes, 0)
    : null;

  const referencesState = (
    <>
      {references?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {references?.status === 'error' ? (
        <ErrorState code={references.code}>{references.message}</ErrorState>
      ) : null}
    </>
  );

  return (
    <section className="flex flex-col gap-4" aria-label="Índices, curvas e calendários">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FilterChips<ReferenceView>
          label="Mostrar"
          value={view}
          onChange={(next) => go({ visao: next === 'indices' ? null : next, serie: null })}
          options={[
            { id: 'indices', label: 'Índices', count: data?.series.length ?? null },
            { id: 'curvas', label: 'Curvas e Focus', count: null },
            { id: 'calendarios', label: 'Calendários', count: null },
            { id: 'convencoes', label: 'Convenções', count: data?.convencoes.length ?? null },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          {view === 'indices' && canCollect ? (
            <span className="flex flex-col items-end gap-0.5">
              <Button variant="ghost" disabled={collect.busy} onClick={() => void collectNow()}>
                {collect.busy ? 'Coletando…' : 'Coletar agora'}
              </Button>
              <span className="tnum text-caption text-ink-mute">
                {data?.ultima_coleta
                  ? `Última coleta: ${instant(data.ultima_coleta.iniciada_em)}`
                  : 'Nenhuma coleta ainda'}
              </span>
            </span>
          ) : null}
          {canEdit && view === 'indices' ? (
            <Button variant="primary" onClick={() => setCreatingSeries(true)}>
              Nova série
            </Button>
          ) : null}
          {canEdit && view === 'calendarios' ? (
            <Button variant="primary" onClick={() => setCreatingHoliday(true)}>
              Lançar feriado
            </Button>
          ) : null}
        </div>
      </div>

      {collect.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {collect.error}
        </p>
      ) : null}

      {view === 'indices' ? (
        <>
          {referencesState}
          {data && pendingRequests ? (
            <p className="text-body-md text-ink-mute">
              <span className="tnum">{formatNumber(pendingRequests)}</span> pedido(s) de correção
              aguardam aprovação em{' '}
              <Link
                href="/atividades/aprovacoes"
                className="text-primary underline-offset-2 hover:underline"
              >
                Atividades › Aprovações
              </Link>
              .
            </p>
          ) : null}
          {data ? (
            data.series.length === 0 ? (
              <EmptyState title="Nenhuma série cadastrada">
                As séries do Banco Central aparecem aqui assim que são criadas ou coletadas.
              </EmptyState>
            ) : (
              <DataTable
                caption="Séries de mercado"
                rows={data.series}
                getRowKey={(row) => row.id}
                selectedKey={openId ?? undefined}
                onRowClick={(row) => go({ serie: row.id })}
                maxHeight={640}
                columns={[
                  {
                    key: 'nome',
                    header: 'Série',
                    render: (row) => (
                      <span className="flex flex-col">
                        <span>{row.nome}</span>
                        <span className="tnum text-caption text-ink-mute">{row.codigo}</span>
                      </span>
                    ),
                  },
                  {
                    key: 'tipo',
                    header: 'Tipo',
                    render: (row) => (
                      <span className="flex flex-col">
                        <span>{labelOf(SERIES_TYPE_LABELS, row.tipo)}</span>
                        <span className="text-caption text-ink-mute">
                          {labelOf(SERIES_CATEGORY_LABELS, row.categoria)}
                        </span>
                      </span>
                    ),
                  },
                  { key: 'unidade', header: 'Unidade', render: (row) => row.unidade },
                  {
                    key: 'fonte',
                    header: 'Fonte',
                    render: (row) => (
                      <span className="tnum">{sourceLabel(row.fonte, row.numero_sgs)}</span>
                    ),
                  },
                  {
                    key: 'cobertura',
                    header: 'Cobertura',
                    numeric: true,
                    render: (row) =>
                      row.primeiro && row.ultimo
                        ? `${pointDate(row.tipo, row.primeiro)} – ${pointDate(row.tipo, row.ultimo.data)} · ${formatNumber(row.pontos)}`
                        : null,
                  },
                  {
                    key: 'ultimo',
                    header: 'Último valor',
                    numeric: true,
                    render: (row) => lastValue(row),
                  },
                  {
                    key: 'selos',
                    header: 'Situação',
                    render: (row) => (
                      <span className="flex flex-wrap gap-1">
                        {row.atrasada ? <Pill className={OVERDUE_TONE}>atrasada</Pill> : null}
                        {row.ultimo?.corrigido ? <Pill tone="gold">corrigido</Pill> : null}
                        {row.pedidos_pendentes > 0 ? (
                          <Pill>{row.pedidos_pendentes} pedidos aguardando</Pill>
                        ) : null}
                        {!row.ativa ? <Pill>encerrada</Pill> : null}
                        {row.origem === 'manual' ? <Pill>criada à mão</Pill> : null}
                      </span>
                    ),
                  },
                ]}
              />
            )
          ) : null}
        </>
      ) : null}

      {view === 'curvas' ? (
        <>
          {referencesState}
          {data ? (
            <div className="flex flex-col gap-6">
              <p className="text-body-md text-ink-mute">
                A curva e o Focus não se editam: vêm da ANBIMA e do Banco Central.
              </p>
              <PanelSection title="Curva de juros">
                <FactList
                  items={[
                    ['Fonte', data.curva.fonte],
                    [
                      'Dias guardados',
                      <span key="d" className="tnum">
                        {formatNumber(data.curva.dias)}
                      </span>,
                    ],
                    [
                      'Primeira data',
                      <span key="p" className="tnum">
                        {formatDate(data.curva.primeira)}
                      </span>,
                    ],
                    [
                      'Última data',
                      <span key="u" className="tnum">
                        {formatDate(data.curva.ultima)}
                      </span>,
                    ],
                    [
                      'Vértices',
                      <span key="v" className="tnum">
                        {formatNumber(data.curva.vertices)}
                      </span>,
                    ],
                    [
                      'Última coleta',
                      data.curva.coletada_em ? (
                        <span key="c" className="tnum">
                          {instant(data.curva.coletada_em)}
                        </span>
                      ) : null,
                    ],
                  ]}
                />
                <Link
                  href="/inicio/mercado"
                  className="text-body-md text-primary underline-offset-2 hover:underline"
                >
                  Ver o gráfico da curva em Dashboard › Mercado
                </Link>
              </PanelSection>
              <PanelSection title="Cobertura do Focus">
                <DataTable
                  caption="Cobertura do Focus por indicador"
                  rows={data.focus}
                  getRowKey={(row) => row.indicador}
                  emptyMessage="O Focus ainda não foi coletado."
                  columns={[
                    { key: 'indicador', header: 'Indicador', render: (row) => row.indicador },
                    { key: 'unidade', header: 'Unidade', render: (row) => row.unidade },
                    {
                      key: 'linhas',
                      header: 'Linhas',
                      numeric: true,
                      render: (row) => formatNumber(row.linhas),
                    },
                    {
                      key: 'primeira',
                      header: 'Primeira pesquisa',
                      numeric: true,
                      render: (row) => (row.primeira ? formatDate(row.primeira) : null),
                    },
                    {
                      key: 'ultima',
                      header: 'Última pesquisa',
                      numeric: true,
                      render: (row) => (row.ultima ? formatDate(row.ultima) : null),
                    },
                  ]}
                />
              </PanelSection>
            </div>
          ) : null}
        </>
      ) : null}

      {view === 'calendarios' ? (
        <>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={<ChevronLeft size={16} />}
              onClick={() => go({ ano: String(year - 1) })}
            >
              Anterior
            </Button>
            <span className="tnum text-heading-md text-ink-heading" aria-live="polite">
              {year}
            </span>
            <Button
              variant="ghost"
              size="sm"
              icon={<ChevronRight size={16} />}
              onClick={() => go({ ano: String(year + 1) })}
            >
              Próximo
            </Button>
          </div>
          {calendar?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
          {calendar?.status === 'error' ? (
            <ErrorState code={calendar.code}>{calendar.message}</ErrorState>
          ) : null}
          {withdrawing.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {withdrawing.error}
            </p>
          ) : null}
          {calendar?.status === 'ready' ? (
            <div className="flex flex-col gap-6">
              <PanelSection title="Dias úteis">
                <p className="text-body-md text-ink">
                  <span className="tnum text-heading-md">
                    {formatNumber(calendar.data.dias_uteis)}
                  </span>{' '}
                  dias úteis em <span className="tnum">{calendar.data.ano}</span>, na praça
                  nacional.
                </p>
              </PanelSection>
              <PanelSection title="Praças">
                <p className="text-body-md text-ink-mute">
                  Só a praça nacional conta nos prazos. As demais são consulta.
                </p>
                <ul className="flex flex-col gap-2">
                  {calendar.data.pracas.map((place) => (
                    <li key={place.id} className="flex flex-col text-body-md">
                      <span className="flex items-center gap-2 text-ink">
                        {place.nome}
                        {place.conta ? <Pill tone="gold">conta nos prazos</Pill> : null}
                      </span>
                      <span className="text-caption text-ink-mute">{place.uso}</span>
                    </li>
                  ))}
                </ul>
              </PanelSection>
              <PanelSection title="Feriados">
                {calendar.data.feriados.length === 0 ? (
                  <EmptyState title="Nenhum feriado neste ano">
                    O calendário da ANBIMA ainda não traz feriados para {calendar.data.ano}.
                  </EmptyState>
                ) : (
                  <DataTable
                    caption="Feriados do ano"
                    rows={calendar.data.feriados}
                    getRowKey={(row) => row.id ?? `${row.praca}|${row.data}`}
                    maxHeight={520}
                    columns={[
                      {
                        key: 'data',
                        header: 'Data',
                        numeric: true,
                        render: (row) => (
                          <span>
                            {formatDate(row.data)}{' '}
                            <span className="text-caption text-ink-mute">
                              {weekdayName(row.data)}
                            </span>
                          </span>
                        ),
                      },
                      {
                        key: 'nome',
                        header: 'Feriado',
                        render: (row) => (
                          <span className="flex items-center gap-2">
                            {row.nome}
                            {row.fim_de_semana ? <Pill>fim de semana</Pill> : null}
                          </span>
                        ),
                      },
                      {
                        key: 'praca',
                        header: 'Praça',
                        render: (row) => labelOf(PLACE_LABELS, row.praca),
                      },
                      {
                        key: 'origem',
                        header: 'Origem',
                        render: (row) => holidayOrigin(row.origem, row.lancado_por, row.lancado_em),
                      },
                      ...(canEdit
                        ? [
                            {
                              key: 'acao',
                              header: '',
                              render: (row: Holiday) =>
                                row.origem === 'lancado' && row.id ? (
                                  <Button
                                    size="sm"
                                    variant={withdrawing.id === row.id ? 'destructive' : 'ghost'}
                                    onClick={() => void withdraw(row)}
                                  >
                                    {withdrawing.id === row.id ? 'Confirmar' : 'Retirar'}
                                  </Button>
                                ) : null,
                            },
                          ]
                        : []),
                    ]}
                  />
                )}
              </PanelSection>
            </div>
          ) : null}
        </>
      ) : null}

      {view === 'convencoes' ? (
        <>
          {referencesState}
          {data ? (
            <DataTable
              caption="Convenções de contagem"
              rows={data.convencoes}
              getRowKey={(row) => row.id}
              emptyMessage="Nenhuma convenção cadastrada."
              columns={[
                { key: 'nome', header: 'Convenção', render: (row) => row.nome },
                { key: 'regra', header: 'Regra', render: (row) => row.regra },
                { key: 'onde', header: 'Onde é usada', render: (row) => row.onde },
                {
                  key: 'uso',
                  header: 'Situação',
                  render: (row) =>
                    row.em_uso ? <Pill tone="gold">em uso</Pill> : <Pill>prevista</Pill>,
                },
              ]}
            />
          ) : null}
        </>
      ) : null}

      {view === 'indices' && openSeries ? (
        <SeriesPanel
          key={openSeries.id}
          series={openSeries}
          canEdit={canEdit}
          onClose={() => go({ serie: null })}
          onChanged={reload}
        />
      ) : null}

      {creatingSeries ? (
        <NewSeriesModal
          onClose={() => setCreatingSeries(false)}
          onCreated={() => {
            setCreatingSeries(false);
            reload();
          }}
        />
      ) : null}
      {creatingHoliday ? (
        <NewHolidayModal
          onClose={() => setCreatingHoliday(false)}
          onCreated={() => {
            setCreatingHoliday(false);
            reload();
          }}
        />
      ) : null}
    </section>
  );
}
