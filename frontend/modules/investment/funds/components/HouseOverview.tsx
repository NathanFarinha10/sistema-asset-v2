'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { BarList } from '@/shared/components/ui/BarList';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Field, Select } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { Bucket, Comparison, HouseOverview as House } from '../schemas/house.schemas';
import { getHouse } from '../services/funds.service';
import { businessDays, houseCsv, signedPct, SOURCE_LABELS } from '../utils/houseView';

const load = (key: string) => getHouse(new URLSearchParams(key));

const SEALS: Record<string, DataStatus> = {
  oficial: 'official',
  gerencial: 'managerial',
  estimado: 'estimated',
};

const comparisonFigure = (label: string, c: Comparison) => ({
  label,
  value:
    c.variacao === null
      ? '—'
      : `${c.variacao >= 0 ? '+' : '−'}${formatMillions(Math.abs(c.variacao))}`,
  context:
    c.aum === null
      ? 'antes da primeira carteira'
      : `${signedPct(c.variacao_pct)} · era ${formatCurrency(c.aum)}`,
  status: 'official' as const,
});

function Bars({ title, items, caption }: { title: string; items: Bucket[]; caption?: string }) {
  return (
    <Card title={title} description={caption}>
      <BarList
        label={title}
        items={items.map((b) => ({
          key: b.chave,
          label: b.nome,
          value: formatCurrency(b.valor),
          pct: b.pct,
        }))}
      />
    </Card>
  );
}

function download(h: House) {
  const blob = new Blob([`﻿${houseCsv(h)}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `aum-${h.data}${h.gestora ? `-${h.gestora}` : ''}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Dashboard Geral › Visão da gestora (pacote dashboard-geral): o AUM bruto numa data, as
 * variações, as quebras, a receita de gestão estimada, a captação e as carteiras que entraram.
 * Os números vêm prontos dos motores; a tela só mostra.
 */
export function HouseOverview() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const manager = params.get('gestora');

  const query = new URLSearchParams();
  if (context.referenceDate) query.set('data', context.referenceDate);
  if (context.knownAt) query.set('conhecido', context.knownAt);
  if (manager && /^(\d{14}|nao_informada)$/.test(manager)) query.set('gestora', manager);
  const remote = useRemote(query.toString(), load);

  const setManager = (value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set('gestora', value);
    else next.delete('gestora');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="figures" />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const h = remote.data;
  if (!h) {
    return (
      <EmptyState title="Nenhuma carteira ainda">
        Os números aparecem quando a primeira carteira for carregada.
      </EmptyState>
    );
  }

  const stale = h.carteiras.filter((c) => c.parada);
  const seal = (id: string) => SEALS[h.metricas.find((m) => m.id === id)?.selo ?? 'oficial'];

  return (
    <section className="flex flex-col gap-6" aria-label="Visão da gestora">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label="Gestora" className="min-w-64">
          <Select value={h.gestora ?? ''} onChange={(event) => setManager(event.target.value)}>
            <option value="">Todas as gestoras</option>
            {h.gestoras.map((g) => (
              <option key={g.chave} value={g.chave}>
                {g.nome} ({formatNumber(g.fundos)} fundos)
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-center gap-3">
          <p className="text-caption text-ink-mute">
            Data <span className="tnum">{formatDate(h.data)}</span>
            {context.referenceDate && context.referenceDate !== h.data
              ? ` (a última com carteira até ${formatDate(context.referenceDate)})`
              : ''}
          </p>
          <Button variant="secondary" onClick={() => download(h)}>
            Exportar
          </Button>
        </div>
      </div>

      <FiguresBand
        figures={[
          {
            label: 'AUM bruto',
            value: formatMillions(h.aum_bruto),
            context: `${formatCurrency(h.aum_bruto)} · ${formatNumber(h.fundos)} fundos · ${formatNumber(h.classes)} classes`,
            status: seal('aum_bruto'),
          },
          comparisonFigure('Em 30 dias', h.comparacao.dias_30),
          comparisonFigure('Desde o fim do ano', h.comparacao.fim_do_ano),
          comparisonFigure('Em 12 meses', h.comparacao.meses_12),
        ]}
      />

      <p className="text-body-md text-ink-secondary">
        O AUM bruto soma o PL da carteira mais recente de cada classe até{' '}
        <span className="tnum">{formatDate(h.data)}</span>, de{' '}
        <span className="tnum">{formatDate(h.janela.de)}</span> a{' '}
        <span className="tnum">{formatDate(h.janela.ate)}</span>. Conta duas vezes a cota de um
        fundo da casa dentro de outro.
        {stale.length > 0 ? (
          <span className="text-overdue">
            {' '}
            {formatNumber(stale.length)} classe(s) entram com carteira de mais de{' '}
            {formatNumber(h.parada_acima_de_dias_uteis)} dias úteis.
          </span>
        ) : null}
      </p>

      <FiguresBand
        figures={[
          {
            label: 'Receita de gestão estimada (ano)',
            value: formatMillions(h.receita_gestao.anual),
            context: `cobre ${formatNumber(h.receita_gestao.cobertura_pct, 0)}% do AUM; ${formatCurrency(h.receita_gestao.aum_sem_taxa)} sem taxa no cadastro`,
            status: seal('receita_gestao_estimada'),
          },
          {
            label: 'Taxa média',
            value:
              h.receita_gestao.taxa_media_aa === null
                ? '—'
                : `${formatNumber(h.receita_gestao.taxa_media_aa, 2)}% a.a.`,
            context: 'sobre o AUM com taxa',
            status: seal('receita_gestao_estimada'),
          },
          {
            label: 'Captação líquida (12 meses)',
            value: formatMillions(h.captacao_12_meses.liquida),
            context: `entradas ${formatCurrency(h.captacao_12_meses.entradas)}; saídas ${formatCurrency(Math.abs(h.captacao_12_meses.saidas))}`,
            status: seal('captacao_liquida_estimada'),
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Bars title="Por gestora" items={h.por_gestora} />
        <Bars
          title="Por tipo de fundo"
          items={h.por_tipo}
          caption="Tipo ANBIMA do cadastro ou da carteira."
        />
        <Bars title="Por administrador" items={h.por_administrador} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Captação líquida por mês"
          description="Estimada pela variação de cotas das carteiras, até haver passivo."
        >
          <table className="w-full text-body-md">
            <caption className="sr-only">Captação líquida por mês</caption>
            <thead>
              <tr className="border-b border-hairline text-left text-caption text-ink-mute">
                <th className="py-1 font-normal">Mês</th>
                <th className="py-1 text-right font-normal">Entradas</th>
                <th className="py-1 text-right font-normal">Saídas</th>
                <th className="py-1 text-right font-normal">Líquida</th>
              </tr>
            </thead>
            <tbody>
              {h.captacao_mensal.map((m) => (
                <tr key={m.mes} className="border-b border-hairline/60">
                  <td className="tnum py-1">{m.mes.split('-').reverse().join('/')}</td>
                  <td className="tnum py-1 text-right">{formatCurrency(m.entradas)}</td>
                  <td className="tnum py-1 text-right">{formatCurrency(m.saidas)}</td>
                  <td className="tnum py-1 text-right">{formatCurrency(m.liquida)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card
          title="Maiores variações de cota"
          description="Contra a carteira anterior da mesma fonte. Cota divulgada, sem ajuste por evento."
        >
          {h.maiores_variacoes.length === 0 ? (
            <p className="text-body-md text-ink-mute">Sem duas carteiras da mesma fonte.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-body-md">
              {h.maiores_variacoes.map((v) => (
                <li key={`${v.fundo_id}-${v.classe_nome}`} className="flex justify-between gap-3">
                  <span className="flex flex-col">
                    <span>{v.fundo_nome}</span>
                    <span className="tnum text-caption text-ink-mute">
                      {v.classe_nome ? `${v.classe_nome} · ` : ''}
                      {formatDate(v.de)} → {formatDate(v.ate)}
                    </span>
                  </span>
                  <span className="tnum">{formatPercent(v.variacao, 2, true)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Carteiras que entraram no AUM">
        <table className="w-full text-body-md">
          <caption className="sr-only">Carteiras somadas</caption>
          <thead>
            <tr className="border-b border-hairline text-left text-caption text-ink-mute">
              <th className="py-1 font-normal">Fundo e classe</th>
              <th className="py-1 font-normal">Gestora</th>
              <th className="py-1 text-right font-normal">Carteira</th>
              <th className="py-1 text-right font-normal">PL</th>
            </tr>
          </thead>
          <tbody>
            {h.carteiras.map((c) => (
              <tr key={c.classe_id} className="border-b border-hairline/60">
                <td className="py-1">
                  {c.fundo_nome}
                  {c.classe_nome && c.classe_nome !== 'Classe única' ? ` · ${c.classe_nome}` : ''}
                </td>
                <td className="py-1 text-ink-secondary">{c.gestora ?? '—'}</td>
                <td className={`tnum py-1 text-right ${c.parada ? 'text-overdue' : ''}`}>
                  {formatDate(c.data)}
                  <span className="block text-caption text-ink-mute">
                    {SOURCE_LABELS[c.fonte] ?? c.fonte}
                    {c.dias_uteis > 0 ? ` · ${businessDays(c.dias_uteis)}` : ''}
                  </span>
                </td>
                <td className="tnum py-1 text-right">{formatCurrency(c.pl)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <details className="text-body-md text-ink-secondary">
        <summary className="cursor-pointer text-ink">Definições dos números (catálogo)</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {h.metricas.map((m) => (
            <li key={m.id}>
              <span className="text-ink">{m.nome}:</span> {m.definicao}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
