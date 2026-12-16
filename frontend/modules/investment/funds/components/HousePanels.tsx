'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { BarChart } from '@/shared/components/ui/BarChart';
import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import type { Figure } from '@/shared/components/ui/FiguresBand';
import { entityHref } from '@/shared/config/navigation';
import { negativeClass } from '@/shared/utils/negativeNumber';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { Bucket, Comparison, HouseOverview } from '../schemas/house.schemas';
import { signedPct } from '../utils/houseView';

/**
 * Os blocos dos Big Numbers que o painel da casa (Dashboard Geral) e a página da gestora
 * dividem. Os números vêm prontos do motor; aqui só se mostram.
 */

export const comparisonFigure = (label: string, c: Comparison): Figure => ({
  label,
  value:
    c.variacao === null
      ? '—'
      : `${c.variacao >= 0 ? '+' : '−'}${formatMillions(Math.abs(c.variacao))}`,
  context:
    c.aum === null
      ? 'antes da primeira carteira'
      : `${signedPct(c.variacao_pct)} · era ${formatCurrency(c.aum)}`,
});

/** As três comparações do AUM: em 30 dias, no ano e em 12 meses. */
export const comparisonFigures = (h: HouseOverview): Figure[] => [
  comparisonFigure('Em 30 dias', h.comparacao.dias_30),
  comparisonFigure('Year to Date', h.comparacao.fim_do_ano),
  comparisonFigure('Em 12 meses', h.comparacao.meses_12),
];

/** O maior fundo e os três maiores, em % do AUM (a concentração, que a API entrega pronta). */
export const concentrationFigures = (h: HouseOverview): Figure[] => [
  {
    label: 'Maior fundo',
    value: h.concentracao.maior_fundo ? `${formatNumber(h.concentracao.maior_fundo.pct, 1)}%` : '—',
    context: h.concentracao.maior_fundo
      ? `${h.concentracao.maior_fundo.nome.toLocaleUpperCase('pt-BR')} · do AUM`
      : undefined,
  },
  {
    label: '3 maiores fundos',
    value: h.concentracao.maior_fundo
      ? `${formatNumber(h.concentracao.tres_maiores_pct, 1)}%`
      : '—',
    context: `de ${formatNumber(h.concentracao.fundos)} fundos`,
  },
];
export function Bars({
  title,
  items,
  caption,
}: {
  title: string;
  items: Bucket[];
  caption?: string;
}) {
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

/**
 * A composição do AUM (o que é contínuo, e não do dia a dia): por tipo de fundo e por
 * administrador, mais o que vier em `children` (a exposição por classe de ativo, que é de outro
 * módulo e entra pela casca). `byManager` acrescenta a divisão por gestora, para a casa inteira.
 */
export function CompositionGrid({
  h,
  byManager = false,
  children,
}: {
  h: HouseOverview;
  byManager?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {byManager ? <Bars title="Por gestora" items={h.por_gestora} /> : null}
      <Bars title="Por tipo de fundo (Anbima)" items={h.por_tipo} />
      <Bars title="Por administrador" items={h.por_administrador} />
      {children}
    </div>
  );
}

export function MonthlyCaptureCard({ h }: { h: HouseOverview }) {
  const capture = h.captacao_12_meses;
  const hasCapture = h.captacao_mensal.some((m) => m.entradas !== 0 || m.saidas !== 0);
  return (
    <Card
      title="Captação líquida por mês"
      description="Entradas sobem e saídas descem; o que vale é o lançado nos fundos."
    >
      {!hasCapture ? (
        <p className="text-body-md text-ink-mute">
          Nenhuma captação lançada nos fundos nos últimos 12 meses.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <BarChart
            label="Entradas e saídas de captação, mês a mês"
            netLabel="Líquida"
            series={[
              { key: 'entradas', label: 'Entradas' },
              { key: 'saidas', label: 'Saídas' },
            ]}
            groups={h.captacao_mensal.map((m) => ({
              label: m.mes.slice(5, 7) + '/' + m.mes.slice(2, 4),
              values: { entradas: Math.abs(m.entradas), saidas: -Math.abs(m.saidas) },
            }))}
            formatTick={(value, decimals) => `${formatNumber(value / 1_000_000, decimals)} mi`}
            formatValue={formatMillions}
          />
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
                  <td
                    className={`tnum py-1 text-right ${negativeClass(formatCurrency(m.liquida))}`}
                  >
                    {formatCurrency(m.liquida)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {capture.fundos_sem_condominio > 0 ? (
        <p className="mt-3 text-caption text-ink-mute">
          {formatNumber(capture.fundos_sem_condominio)} fundo(s) sem condomínio no Cadastro (aberto
          ou fechado) ainda não aceitam lançamento de captação.
        </p>
      ) : null}
    </Card>
  );
}
export function VariationsCard({ h }: { h: HouseOverview }) {
  return (
    <Card title="Maiores variações de cota" description="Contra a carteira anterior.">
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
  );
}

/**
 * Os fundos somados no AUM, um por linha, com as subclasses juntas. Com `link`, o nome do fundo abre
 * a página dele; `showManager` mostra a gestora (some na página da própria gestora).
 */
export function FundsCard({
  h,
  showManager = true,
  link = false,
  title = 'Fundos e Carteiras',
}: {
  h: HouseOverview;
  showManager?: boolean;
  link?: boolean;
  title?: string;
}) {
  return (
    <Card title={title}>
      <table className="w-full text-body-md">
        <caption className="sr-only">Fundos somados no AUM, com as subclasses juntas</caption>
        <thead>
          <tr className="border-b border-hairline text-left text-caption text-ink-mute">
            <th className="py-1 font-normal">Fundo</th>
            {showManager ? <th className="py-1 font-normal">Gestora</th> : null}
            <th className="py-1 text-right font-normal">Última Carteira</th>
            <th className="py-1 text-right font-normal">PL</th>
            <th className="py-1 text-right font-normal">% do AUM</th>
          </tr>
        </thead>
        <tbody>
          {h.fundos_no_aum.map((f) => (
            <tr key={f.fundo_id} className="border-b border-hairline/60">
              <td className="py-1">
                {link ? (
                  <Link
                    href={entityHref({ entityType: 'fundo', id: f.fundo_id })}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    {f.fundo_nome.toLocaleUpperCase('pt-BR')}
                  </Link>
                ) : (
                  f.fundo_nome.toLocaleUpperCase('pt-BR')
                )}
                {f.classes > 1 ? (
                  <span className="text-caption text-ink-mute"> · {f.classes} subclasses</span>
                ) : null}
              </td>
              {showManager ? <td className="py-1 text-ink-secondary">{f.gestora ?? '—'}</td> : null}
              <td className={`tnum py-1 text-right ${f.parada ? 'text-overdue' : ''}`}>
                {formatDate(f.data)}
              </td>
              <td className="tnum py-1 text-right">{formatCurrency(f.pl)}</td>
              <td className="tnum py-1 text-right">{formatNumber(f.pct_aum, 1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
