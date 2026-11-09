'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DateInput, Field } from '@/shared/components/ui/Field';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { MarketOverview as Market, MarketSeries } from '../schemas/market.schemas';
import { collectMarket, getMarket } from '../services/market.service';

import { YieldCurveChart } from './YieldCurveChart';

const load = (key: string) => getMarket(new URLSearchParams(key.split('|')[0]));

const pp = (v: number | null) =>
  v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumber(Math.abs(v), 2)} p.p.`;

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

const tile = (s: MarketSeries | undefined, compare: string | null): Figure | null => {
  if (!s) return null;
  const stale = s.atrasada ? ' · atrasada' : '';
  if (s.tipo === 'taxa_diaria') {
    return {
      label: `${s.nome} (ao ano)`,
      value: s.anualizada === null ? '—' : `${formatNumber(s.anualizada, 2)}%`,
      context: `${formatDate(s.ultimo?.data)} · 12 meses ${formatPercent(s.doze_meses, 2)}${stale}${
        compare && s.comparado?.anualizada != null
          ? ` · em ${formatDate(compare)}: ${formatNumber(s.comparado.anualizada, 2)}%`
          : ''
      }`,
      status: 'official',
    };
  }
  if (s.tipo === 'inflacao_mensal') {
    return {
      label: `${s.nome} 12 meses`,
      value: formatPercent(s.doze_meses, 2),
      context: `até ${lastDate(s)} · no mês ${formatNumber(s.ultimo?.valor, 2)}% · no ano ${formatPercent(s.no_ano, 2)}${stale}`,
      status: 'official',
    };
  }
  return {
    label: s.nome,
    value: value(s),
    context: `${formatDate(s.ultimo?.data)} · ${
      s.em_pontos
        ? `dia ${pp(s.variacao)} · 12 meses ${pp(s.doze_meses)}`
        : `dia ${formatPercent(s.variacao, 2, true)} · 12 meses ${formatPercent(s.doze_meses, 1, true)}`
    }${stale}`,
    status: 'official',
  };
};

function LastCollection({ m }: { m: Market }) {
  const last = m.coletas[0];
  if (!last) return <p className="text-body-md text-ink-mute">Nenhuma coleta ainda.</p>;
  const failed = last.resultados.filter((r) => !r.ok);
  const revised = last.resultados.filter((r) => (r.revisions?.length ?? 0) > 0);
  return (
    <div className="flex flex-col gap-2 text-body-md">
      <p className="text-ink-secondary">
        Última coleta{' '}
        <span className="tnum">
          {new Date(last.iniciada_em).toLocaleString('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            dateStyle: 'short',
            timeStyle: 'short',
          })}
        </span>{' '}
        ({last.gatilho === 'script' ? 'script' : 'botão'}).{' '}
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
    </div>
  );
}

/**
 * Dashboard Geral › Mercado (pacote dashboard-geral, fase B): as séries do BCB, o Focus e a
 * curva da ANBIMA numa data, com outra data para comparar. Os números vêm prontos da API.
 */
export function MarketOverview({ canCollect }: { canCollect: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const compareParam = params.get('comparar');
  const compare = compareParam && /^\d{4}-\d{2}-\d{2}$/.test(compareParam) ? compareParam : null;
  const [version, setVersion] = useState(0);
  const [collecting, setCollecting] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (compare) query.set('comparar', compare);
  const remote = useRemote(`${query.toString()}|${version}`, load);

  const setCompare = (date: string) => {
    const next = new URLSearchParams(params.toString());
    if (date) next.set('comparar', date);
    else next.delete('comparar');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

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

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="figures" />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const m = remote.data;
  const byCode = new Map(m.series.map((s) => [s.codigo, s]));
  const stale = m.series.filter((s) => s.atrasada);

  return (
    <section className="flex flex-col gap-6" aria-label="Mercado">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-end gap-2">
          <Field label="Comparar com">
            <DateInput
              value={compare ?? ''}
              max={m.data}
              onChange={(e) => setCompare(e.target.value)}
            />
          </Field>
          {compare ? (
            <Button variant="ghost" onClick={() => setCompare('')}>
              Tirar comparação
            </Button>
          ) : null}
        </div>
        {canCollect ? (
          <Button variant="secondary" disabled={collecting.busy} onClick={() => void collect()}>
            {collecting.busy ? 'Coletando…' : 'Coletar agora'}
          </Button>
        ) : null}
      </div>
      {collecting.error ? (
        <p role="alert" className="text-body-md text-destructive">
          {collecting.error}
        </p>
      ) : null}
      {stale.length > 0 ? (
        <p className="text-body-md text-overdue">
          Atrasada(s) em {formatDate(m.data)}: {stale.map((s) => s.nome).join(', ')}. A coleta roda
          pelo botão ou pelo script; colete de novo.
        </p>
      ) : null}

      <FiguresBand
        figures={[
          tile(byCode.get('SELIC_META'), compare),
          tile(byCode.get('CDI'), compare),
          tile(byCode.get('IPCA'), compare),
          tile(byCode.get('USD'), compare),
        ].filter((f): f is Figure => f !== null)}
      />

      {m.curva ? (
        <Card
          title="Curva de juros (ETTJ ANBIMA)"
          description={`Prefixada e real (IPCA +) por prazo, em ${formatDate(m.curva.data)}. A inflação implícita está no tooltip e na tabela.`}
        >
          <YieldCurveChart curve={m.curva} compared={m.curva_comparada} />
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
          title="Focus: o que o mercado espera"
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
                        <td key={col.ano} className="tnum py-1 text-right">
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
                  <td className="tnum py-1 text-right">{value(s)}</td>
                  <td className="tnum py-1 text-right">
                    {s.em_pontos
                      ? pp(s.doze_meses)
                      : formatPercent(s.doze_meses, 2, s.tipo === 'indice_nivel')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card title="Coleta">
        <LastCollection m={m} />
        <p className="mt-2 text-caption text-ink-mute">
          Sem agendador interno: rode <code>npm run market:collect</code> por cron ou use o botão.
          Calendário macro ainda não tem fonte.
        </p>
      </Card>

      <details className="text-body-md text-ink-secondary">
        <summary className="cursor-pointer text-ink">Definições dos números (catálogo)</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {m.metricas.map((d) => (
            <li key={d.id}>
              <span className="text-ink">{d.nome}:</span> {d.definicao}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
