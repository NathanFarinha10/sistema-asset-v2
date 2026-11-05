'use client';

import { Calculator } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ProvenanceDrawer } from '@/shared/components/ui/ProvenanceDrawer';
import type { DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate, formatMillions, formatNumber } from '@/shared/utils/format';

import type { ValuationView } from '../schemas/ledger.schemas';
import { PRICE_SOURCE_LABELS, PRICE_SOURCE_SHORT, label } from '../types/ledger.types';

/** O selo do cálculo no vocabulário do DESIGN.md › Estado do dado. */
const SEAL_STATUS: Record<ValuationView['selo'], DataStatus | undefined> = {
  oficial: 'official',
  quebra: 'break',
  estimado: 'estimated',
  gerencial: 'managerial',
  incompleta: undefined,
};

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

function sealExplanation(view: ValuationView): string {
  switch (view.selo) {
    case 'oficial':
      return `Confere com a cota do administrador (até ${formatNumber(view.metodo.politica.toleranceBps)} pb).`;
    case 'quebra':
      return 'Diverge da cota do administrador além da tolerância.';
    case 'estimado':
      return `Sem cota do administrador no dia, e ${formatNumber(view.precos_antigos)} preço(s) têm mais de ${formatNumber(view.metodo.politica.staleAfterDays)} dias: o último preço conhecido foi usado.`;
    case 'gerencial':
      return 'Sem cota do administrador no dia; todos os preços são atuais.';
    case 'incompleta':
      return `Falta preço de ${formatNumber(view.precos_faltando)} ativo(s): a cota não sai.`;
  }
}

/**
 * A cota gerencial do dia, lida do cálculo gravado (a tela não soma nem refaz conta). O selo
 * abre "de onde vem este número"; "Calcular cota" grava uma execução nova.
 */
export function ManagerialQuota({
  view,
  date,
  busy,
  error,
  onRun,
}: {
  view: ValuationView | null;
  date: string;
  busy: boolean;
  error: string | null;
  /** Nulo quando o papel ativo não calcula a cota: o botão não aparece. */
  onRun: (() => void) | null;
}) {
  const [provenance, setProvenance] = useState<Figure | null>(null);
  const status = view ? SEAL_STATUS[view.selo] : undefined;

  const runButton = onRun ? (
    <Button
      variant="secondary"
      icon={<Calculator size={16} aria-hidden="true" />}
      disabled={busy}
      onClick={onRun}
    >
      {busy ? 'Calculando…' : view ? 'Recalcular cota' : 'Calcular cota'}
    </Button>
  ) : null;
  const errorLine = error ? (
    <p role="alert" className="text-body-md text-destructive">
      {error}
    </p>
  ) : null;

  if (!view) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body-md text-ink-secondary">
            A cota gerencial de {formatDate(date)} ainda não foi calculada.
          </p>
          {runButton}
        </div>
        {errorLine}
      </div>
    );
  }

  const official = view.oficial;
  const figures: Figure[] = [
    {
      label: 'PL gerencial',
      value: formatMillions(view.pl),
      status,
      context: formatCurrency(view.pl),
    },
    {
      label: 'Cota gerencial',
      value: view.cota === null ? '—' : formatNumber(view.cota, 8),
      status,
      context: `${formatNumber(view.cotas, 6)} cotas`,
    },
    {
      label: 'Cota do administrador',
      value: official?.cota == null ? '—' : formatNumber(official.cota, 8),
      context:
        official?.diferenca_pb == null
          ? 'Sem carteira do administrador no dia'
          : `Diferença de ${formatNumber(official.diferenca_pb, 2)} pb`,
    },
    {
      label: 'Ativos a mercado',
      value: formatMillions(view.ativos_total),
      context: `${formatCurrency(view.ativos_total)} · ${
        view.precos_antigos > 0
          ? `${formatNumber(view.precos_antigos)} preço(s) antigo(s)`
          : 'preços do dia'
      }`,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body-md text-ink-secondary">{sealExplanation(view)}</p>
        {runButton}
      </div>
      {errorLine}
      {view.desatualizada ? (
        <p className="rounded-md bg-overdue-subdued px-4 py-3 text-body-md text-overdue">
          Depois deste cálculo, {formatNumber(view.mudancas_depois?.lancamentos ?? 0)} lançamento(s)
          e {formatNumber(view.mudancas_depois?.carteiras ?? 0)} carteira(s) de fonte entraram até
          este dia. Recalcule para a cota refletir o livro.
        </p>
      ) : null}
      <FiguresBand figures={figures} onFigureStatusClick={setProvenance} />
      <DataTable
        caption={`Ativos avaliados em ${formatDate(view.data)}`}
        rows={view.ativos}
        getRowKey={(row) => row.instrumento_id}
        density="dense"
        maxHeight={420}
        columns={[
          {
            key: 'ativo',
            header: 'Ativo',
            render: (row) => (
              <span className="inline-flex items-center gap-2">
                {row.instrumento_nome}
                {row.fundo_da_casa ? <Pill>fundo da casa</Pill> : null}
              </span>
            ),
          },
          {
            key: 'quantidade',
            header: 'Quantidade',
            numeric: true,
            render: (row) => formatNumber(row.quantidade, 6),
          },
          {
            key: 'preco',
            header: 'Preço',
            numeric: true,
            render: (row) => (row.preco === null ? '—' : formatNumber(row.preco, 8)),
          },
          {
            key: 'fonte',
            header: 'Fonte do preço',
            render: (row) =>
              row.fonte ? (
                <span
                  className="inline-flex items-center gap-2 whitespace-nowrap"
                  title={label(PRICE_SOURCE_LABELS, row.fonte)}
                >
                  <span>
                    {label(PRICE_SOURCE_SHORT, row.fonte)} ·{' '}
                    <span className="tnum">{formatDate(row.data_preco)}</span>
                  </span>
                  {row.antigo ? <Pill tone="gold">{formatNumber(row.dias)} dias</Pill> : null}
                </span>
              ) : (
                <span className="text-overdue">Sem preço</span>
              ),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => (row.valor === null ? '—' : formatCurrency(row.valor)),
          },
          {
            key: 'custo',
            header: 'Custo',
            numeric: true,
            render: (row) => formatCurrency(row.custo),
          },
        ]}
      />
      {provenance?.status ? (
        <ProvenanceDrawer
          open
          onClose={() => setProvenance(null)}
          figureLabel={`${provenance.label} em ${formatDate(view.data)}`}
          value={provenance.value}
          status={provenance.status}
          entries={[
            { label: 'Cálculo', value: 'Livro de transações avaliado pela hierarquia de preços' },
            { label: 'Calculado em', value: dateTime(view.calculado_em) },
            { label: 'Como sabíamos em', value: dateTime(view.conhecido_em) },
            { label: 'Lançamentos', value: formatNumber(view.lancamentos) },
            {
              label: 'Preços',
              value: `${formatNumber(view.ativos.length - view.precos_faltando)} com preço, ${formatNumber(view.precos_antigos)} antigo(s), ${formatNumber(view.precos_faltando)} faltando`,
            },
            {
              label: 'Cota do administrador',
              value: official
                ? `${label(PRICE_SOURCE_LABELS, official.fonte)}: ${formatNumber(official.cota, 8)} (diferença de ${formatNumber(official.diferenca_pb, 2)} pb; PL ${formatCurrency(official.diferenca_pl)})`
                : 'Sem carteira do administrador no dia',
            },
            {
              label: 'Tolerância',
              value: `${formatNumber(view.metodo.politica.toleranceBps)} pb na cota`,
            },
            {
              label: 'Método',
              value: `posição ${view.metodo.posicao} · preço ${view.metodo.preco} · política ${view.metodo.politica.version}`,
            },
          ]}
          pendingLink={
            view.selo === 'quebra'
              ? 'A cota gerencial diverge da do administrador: confira os lançamentos e os preços do dia.'
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
