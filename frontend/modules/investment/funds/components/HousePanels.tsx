'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import type { Figure } from '@/shared/components/ui/FiguresBand';
import { entityHref } from '@/shared/config/navigation';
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

/** Receita de gestão estimada, taxa média e a captação líquida registrada nos últimos 12 meses. */
export function revenueFigures(h: HouseOverview): Figure[] {
  const capture = h.captacao_12_meses;
  return [
    {
      label: 'Receita de gestão estimada (ano)',
      value: formatMillions(h.receita_gestao.anual),
    },
    {
      label: 'Taxa média',
      value:
        h.receita_gestao.taxa_media_aa === null
          ? '—'
          : `${formatNumber(h.receita_gestao.taxa_media_aa, 2)}% a.a.`,
    },
    {
      label: 'Captação líquida registrada (12 meses)',
      // Sem lançamento, o número é "sem registro", e não captação zero.
      value: capture.fundos_com_lancamento === 0 ? '—' : formatMillions(capture.liquida),
      context:
        capture.fundos_com_lancamento === 0
          ? undefined
          : `entradas ${formatCurrency(capture.entradas)}; saídas ${formatCurrency(Math.abs(capture.saidas))} · ${formatNumber(capture.fundos_com_lancamento)} de ${formatNumber(capture.fundos)} fundos com lançamento`,
    },
  ];
}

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
  return (
    <Card title="Captação líquida por mês">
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
 * Os fundos somados no AUM, um por linha, com as classes juntas. Com `link`, o nome do fundo abre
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
        <caption className="sr-only">Fundos somados no AUM, com as classes juntas</caption>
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
                  <span className="text-caption text-ink-mute"> · {f.classes} classes</span>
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
