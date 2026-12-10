'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber, formatPercent } from '@/shared/utils/format';
import { negativeClass } from '@/shared/utils/negativeNumber';

import type { MarketOverview as Market, MarketSeries } from '../schemas/market.schemas';
import { collectMarket, getMarket } from '../services/market.service';

import { MarketHistoryCharts } from './MarketHistoryCharts';
import { MarketMonthlyTable } from './MarketMonthlyTable';
import { YieldCurveChart } from './YieldCurveChart';

const load = (key: string) => getMarket(new URLSearchParams(key.split('|')[0]));

const pp = (v: number | null) =>
  v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumber(Math.abs(v), 2)} p.p.`;

/** A variação em 12 meses da série: em pontos quando a série é em pontos, senão em %. */
const twelveMonths = (s: MarketSeries) =>
  s.em_pontos ? pp(s.doze_meses) : formatPercent(s.doze_meses, 2, s.tipo === 'indice_nivel');

/** O valor publicado, com a unidade da série. */
const value = (s: MarketSeries) => {
  if (!s.ultimo) return '—';
  if (s.tipo === 'taxa_diaria') return `${formatNumber(s.ultimo.valor, 6)}% a.d.`;
  if (s.tipo === 'inflacao_mensal') return `${formatNumber(s.ultimo.valor, 2)}% no mês`;
  if (s.unidade.startsWith('%')) return `${formatNumber(s.ultimo.valor, 2)}% a.a.`;
  return `${s.unidade.split('/')[0]} ${formatNumber(s.ultimo.valor, 4)}`;
};

const lastDate = (s: MarketSeries) =>
  s.ultimo
    ? s.tipo === 'inflacao_mensal'
      ? s.ultimo.data.slice(0, 7).split('-').reverse().join('/')
      : formatDate(s.ultimo.data)
    : '—';

/**
 * O cartão de cada série: só o rótulo e o valor (pedido do usuário de 16/11/2026: sem a linha
 * de data e variações, e de 26/11/2026: sem o selo de estado). A série atrasada continua avisada
 * na tabela de séries.
 */
const tile = (s: MarketSeries | undefined): Figure | null => {
  if (!s) return null;
  if (s.tipo === 'taxa_diaria') {
    return {
      label: `${s.nome} (ao ano)`,
      value: s.anualizada === null ? '—' : `${formatNumber(s.anualizada, 2)}%`,
    };
  }
  if (s.tipo === 'inflacao_mensal') {
    return { label: `${s.nome} 12 meses`, value: formatPercent(s.doze_meses, 2) };
  }
  return { label: s.nome, value: value(s) };
};

/**
 * O juro real esperado: a Selic meta contra o IPCA que o Focus projeta para os próximos 12 meses.
 * Sem a Selic ou o Focus, o cartão some.
 */
const realRateTile = (m: Market): Figure | null =>
  m.juro_real_esperado
    ? {
        label: 'Juro real esperado',
        value: `${formatNumber(m.juro_real_esperado.valor, 2)}% a.a.`,
      }
    : null;

/**
 * A última coleta, num menu suspenso discreto no pé da página. Fechado, é uma linha miúda; se a
 * última coleta teve fonte com falha, a linha fica em terracota para não passar despercebida.
 */
function CollectionInfo({ m }: { m: Market }) {
  const last = m.coletas[0];
  if (!last) {
    return <p className="text-caption text-ink-mute">Nenhuma coleta ainda.</p>;
  }
  const failed = last.resultados.filter((r) => !r.ok);
  const revised = last.resultados.filter((r) => (r.revisions?.length ?? 0) > 0);
  const when = new Date(last.iniciada_em).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const alert = failed.length > 0 || revised.length > 0;
  return (
    <details className="text-caption text-ink-mute">
      <summary className={`w-fit cursor-pointer ${alert ? 'text-overdue' : ''}`}>
        Última coleta <span className="tnum">{when}</span>
        {failed.length > 0 ? ` · ${formatNumber(failed.length)} fonte(s) com falha` : ''}
      </summary>
      <div className="mt-2 flex flex-col gap-1">
        <p>
          Coleta por {last.gatilho === 'script' ? 'script' : 'botão'}.{' '}
          {failed.length === 0 ? 'Todas as fontes responderam.' : null}
        </p>
        {failed.map((r) => (
          <p key={r.item} role="alert" className="text-overdue">
            {r.item}: {r.error}
          </p>
        ))}
        {revised.map((r) => (
          <p key={r.item} className="text-overdue">
            {r.item}: a fonte revisou {formatNumber(r.revisions?.length ?? 0)} ponto(s); o guardado
            não foi trocado.
          </p>
        ))}
        <p>
          Sem agendador interno: rode <code>npm run market:collect</code> por cron ou use o botão.
          Calendário macro ainda não tem fonte.
        </p>
      </div>
    </details>
  );
}

/**
 * Dashboard Geral › Mercado (pacote dashboard-geral, fase B): as séries do BCB, o Focus e a
 * curva da ANBIMA numa data. O título e o botão "Coletar agora" ficam na mesma linha. Os números
 * vêm prontos da API.
 */
export function MarketOverview({ canCollect, title }: { canCollect: boolean; title: string }) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const [version, setVersion] = useState(0);
  const [collecting, setCollecting] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  const remote = useRemote(`${query.toString()}|${version}`, load);

  const collect = async () => {
    setCollecting({ busy: true, error: null });
    try {
      await collectMarket();
      setCollecting({ busy: false, error: null });
      setVersion((v) => v + 1);
    } catch (error) {
      setCollecting({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível coletar.',
      });
    }
  };

  return (
    <section className="flex flex-col gap-6" aria-label="Mercado">
      <PageHeader
        title={title}
        actions={
          canCollect ? (
            <Button variant="secondary" disabled={collecting.busy} onClick={() => void collect()}>
              {collecting.busy ? 'Coletando…' : 'Coletar agora'}
            </Button>
          ) : undefined
        }
      />
      {collecting.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {collecting.error}
        </p>
      ) : null}
      {!remote || remote.status === 'loading' ? (
        <LoadingSkeleton variant="figures" />
      ) : remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : (
        <MarketBody m={remote.data} />
      )}
    </section>
  );
}

/** Tudo o que a aba mostra abaixo do título: cartões, gráficos, quadro mensal, curva e tabelas. */
function MarketBody({ m }: { m: Market }) {
  const byCode = new Map(m.series.map((s) => [s.codigo, s]));

  return (
    <>
      <FiguresBand
        figures={[
          tile(byCode.get('SELIC_META')),
          tile(byCode.get('CDI')),
          tile(byCode.get('IPCA')),
          realRateTile(m),
          tile(byCode.get('USD')),
        ].filter((f): f is Figure => f !== null)}
      />

      <MarketHistoryCharts date={m.data} />

      <MarketMonthlyTable date={m.data} />

      {m.curva ? (
        <Card
          title="Curva de juros (ETTJ ANBIMA)"
          description={`Prefixada e real (IPCA +) por prazo, em ${formatDate(m.curva.data)}. A inflação implícita está no tooltip e na tabela.`}
        >
          <YieldCurveChart curve={m.curva} />
        </Card>
      ) : (
        <Card title="Curva de juros (ETTJ ANBIMA)">
          <p className="text-body-md text-ink-mute">
            Sem curva guardada até {formatDate(m.data)}. O histórico começa na primeira coleta.
          </p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Boletim Focus"
          description={
            m.focus[0]
              ? `Mediana da pesquisa de ${formatDate(m.focus[0].pesquisa)}; entre parênteses, a de uma semana antes.`
              : undefined
          }
        >
          {m.focus.length === 0 ? (
            <p className="text-body-md text-ink-mute">Sem pesquisa do Focus guardada até a data.</p>
          ) : (
            <table className="w-full text-body-md">
              <caption className="sr-only">Focus por ano</caption>
              <thead>
                <tr className="border-b border-hairline text-left text-caption text-ink-mute">
                  <th className="py-1 font-normal">Indicador</th>
                  {m.focus[0].anos.map((a) => (
                    <th key={a.ano} className="tnum py-1 text-right font-normal">
                      {a.ano}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m.focus.map((f) => (
                  <tr key={f.indicador} className="border-b border-hairline/60">
                    <td className="py-1">
                      {f.indicador}
                      <span className="block text-caption text-ink-mute">{f.unidade}</span>
                    </td>
                    {m.focus[0].anos.map((col) => {
                      const y = f.anos.find((a) => a.ano === col.ano);
                      return (
                        <td
                          key={col.ano}
                          className={`tnum py-1 text-right ${y ? negativeClass(formatNumber(y.mediana, 2)) : ''}`}
                        >
                          {y ? formatNumber(y.mediana, 2) : '—'}
                          {y?.anterior != null ? (
                            <span className="block text-caption text-ink-mute">
                              ({formatNumber(y.anterior, 2)})
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Séries" description="BCB SGS. Inflação pelo mês de referência.">
          <table className="w-full text-body-md">
            <caption className="sr-only">Séries de mercado</caption>
            <thead>
              <tr className="border-b border-hairline text-left text-caption text-ink-mute">
                <th className="py-1 font-normal">Série</th>
                <th className="py-1 text-right font-normal">Último</th>
                <th className="py-1 text-right font-normal">12 meses</th>
              </tr>
            </thead>
            <tbody>
              {m.series.map((s) => (
                <tr key={s.codigo} className="border-b border-hairline/60">
                  <td className="py-1">
                    {s.nome}
                    <span
                      className={`block text-caption ${s.atrasada ? 'text-overdue' : 'text-ink-mute'}`}
                    >
                      {lastDate(s)}
                      {s.atrasada ? ' · atrasada' : ''} · {s.fonte}
                    </span>
                  </td>
                  <td className={`tnum py-1 text-right ${negativeClass(value(s))}`}>{value(s)}</td>
                  <td className={`tnum py-1 text-right ${negativeClass(twelveMonths(s))}`}>
                    {twelveMonths(s)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <CollectionInfo m={m} />
    </>
  );
}
