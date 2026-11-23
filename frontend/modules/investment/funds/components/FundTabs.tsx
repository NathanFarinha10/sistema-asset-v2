'use client';

import Link from 'next/link';
import { useState } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundDetail, PositionSummary } from '../schemas/funds.schemas';
import { getFundRegistry } from '../services/funds.service';
import { CLASS_KIND_LABELS, isLate, positionStatus, SOURCE_LABELS } from '../utils/fundView';

import { DayPortfolioPanel } from './DayPortfolioPanel';
import { FundEvolutionCharts, FundSheet, FundStructureCard } from './FundPanoramaPanels';

function PositionCell({ position }: { position: PositionSummary | null }) {
  if (!position) return <span className="text-ink-mute">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="tnum">{formatDate(position.data)}</span>
      <StatusSeal status={positionStatus(position)} compact />
    </span>
  );
}

/**
 * Panorama: a evolução do PL e da cota patrimonial, a última carteira de cada classe e a
 * ficha do fundo.
 */
export function FundPanorama({
  fund,
  classId,
  query,
}: {
  fund: FundDetail;
  classId: string | null;
  query: string;
}) {
  // As classes vivas primeiro; a encerrada fica no fim, sem atraso (não recebe mais carteira).
  const classes = [...fund.classes].sort((a, b) => Number(a.encerrada) - Number(b.encerrada));
  return (
    <div className="flex flex-col gap-6">
      <FundEvolutionCharts fundId={fund.id} classId={classId} query={query} />
      {fund.estrutura ? <FundStructureCard structure={fund.estrutura} /> : null}
      <div className="flex flex-col gap-3">
        <DataTable
          caption="Classes do fundo"
          rows={classes}
          getRowKey={(row) => row.id}
          columns={[
            {
              key: 'classe',
              header: 'Classe',
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {row.nome}
                  {row.encerrada ? <Pill>encerrada</Pill> : null}
                </span>
              ),
            },
            {
              key: 'carteira',
              header: 'Última carteira',
              numeric: true,
              render: (row) => <PositionCell position={row.ultima_carteira} />,
            },
            {
              key: 'pl',
              header: 'PL',
              numeric: true,
              render: (row) => formatCurrency(row.ultima_carteira?.pl ?? null),
            },
            {
              key: 'cota',
              header: 'Cota',
              numeric: true,
              render: (row) =>
                row.ultima_carteira ? formatNumber(row.ultima_carteira.cota, 8) : '—',
            },
            {
              key: 'dias',
              header: 'Atraso',
              numeric: true,
              render: (row) =>
                row.dias_desde === null || row.encerrada ? (
                  '—'
                ) : (
                  <span className={isLate(row.dias_desde) ? 'text-overdue' : undefined}>
                    {formatNumber(row.dias_desde)} dias
                  </span>
                ),
            },
          ]}
        />
        <p className="text-caption text-ink-mute">A fonte de cada carteira está na aba Carteira.</p>
      </div>
      <FundSheet fundId={fund.id} classId={classId} query={query} />
    </div>
  );
}

/** Carteira: o histórico curto da classe e as linhas da carteira escolhida. */
export function FundPortfolio({
  fund,
  classId,
  query,
}: {
  fund: FundDetail;
  classId: string | null;
  query: string;
}) {
  // A classe é a da página (barra de classes); a encerrada não entra na barra.
  const chosen = fund.classes.find((c) => c.id === classId) ?? null;
  const [positionId, setPositionId] = useState<string | null>(null);
  const selected =
    chosen?.historico.find((p) => p.carteira_id === positionId) ?? chosen?.historico[0] ?? null;

  if (!chosen) {
    return <EmptyState title="Sem classes">O fundo não tem classe no cadastro.</EmptyState>;
  }

  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Histórico de carteiras">
        <p className="mb-3 text-body-md text-ink-secondary">
          Selecione uma data para ver os ativos. Para consultar períodos anteriores, mude a data de
          referência no topo da página.
        </p>
        {chosen.historico.length === 0 ? (
          <EmptyState title="Sem carteira até a data">
            Consulte o{' '}
            <Link
              href="/operacao/backoffice/ingestao"
              className="text-primary underline-offset-2 hover:underline"
            >
              histórico de arquivos
            </Link>{' '}
            para acompanhar os XMLs recebidos.
          </EmptyState>
        ) : (
          <DataTable
            caption={`Carteiras de ${chosen.nome}`}
            rows={chosen.historico}
            getRowKey={(row) => row.carteira_id}
            selectedKey={selected?.carteira_id}
            onRowClick={(row) => setPositionId(row.carteira_id)}
            density="dense"
            maxHeight={300}
            columns={[
              {
                key: 'data',
                header: 'Data',
                numeric: true,
                render: (row) => <PositionCell position={row} />,
              },
              {
                key: 'fonte',
                header: 'Fonte',
                render: (row) => SOURCE_LABELS[row.fonte] ?? row.fonte,
              },
              { key: 'pl', header: 'PL', numeric: true, render: (row) => formatCurrency(row.pl) },
              {
                key: 'cota',
                header: 'Cota',
                numeric: true,
                render: (row) => formatNumber(row.cota, 8),
              },
              {
                key: 'concilia',
                header: 'Validação de valores',
                render: (row) =>
                  row.concilia ? (
                    'Valores conferidos'
                  ) : (
                    <span className="text-overdue">Valores divergentes</span>
                  ),
              },
            ]}
          />
        )}
      </PanelSection>
      {selected ? (
        <DayPortfolioPanel
          fundId={fund.id}
          fundName={fund.nome}
          className={chosen.nome}
          positionId={selected.carteira_id}
          query={query}
          multiClassMemory={
            fund.classes.filter((c) => !c.encerrada).length > 1 && selected.fonte !== 'xml_anbima'
          }
        />
      ) : null}{' '}
    </div>
  );
}

const loadRegistry = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getFundRegistry(id, new URLSearchParams(query));
};

/** Cadastro: resumo de leitura; a edição fica em Cadastro › Fundos e classes. */
export function FundRegistryTab({ fundId, query }: { fundId: string; query: string }) {
  const remote = useRemote(`${fundId}?${query}`, loadRegistry);
  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const fund = remote.data;
  const party = (p: { cnpj: string | null; nome: string | null } | null) =>
    p ? [p.nome, formatCnpj(p.cnpj)].filter(Boolean).join(' · ') : null;
  const fee = (value: number | null) => (value === null ? null : `${formatNumber(value, 4)}% a.a.`);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <Link
          href={`/cadastro/fundos?fundo=${fund.id}`}
          className="inline-flex min-h-9 items-center rounded-full border border-hairline-input px-4 text-body-md text-ink hover:bg-canvas-soft"
        >
          Editar no Cadastro
        </Link>
      </div>
      <PanelSection title="Ficha">
        <FactList
          items={[
            [
              'CNPJ',
              <span key="c" className="tnum">
                {formatCnpj(fund.cnpj)}
              </span>,
            ],
            ['Tipo ANBIMA', fund.tipo_anbima],
            ['Condomínio', fund.condominio],
            [
              'Listado',
              fund.listado === null ? null : fund.listado ? `Sim (${fund.ticker ?? '—'})` : 'Não',
            ],
            ['Gestora', party(fund.gestora)],
            ['Administrador', party(fund.administrador)],
            ['Custodiante', party(fund.custodiante)],
            ['Taxa de gestão', fee(fund.taxas.gestao)],
            ['Taxa de administração', fee(fund.taxas.administracao)],
            ['Taxa de custódia', fee(fund.taxas.custodia)],
          ]}
        />
      </PanelSection>
      <PanelSection title="Classes">
        <DataTable
          caption="Classes do cadastro"
          rows={fund.classes}
          getRowKey={(row) => row.id}
          density="dense"
          columns={[
            {
              key: 'nome',
              header: 'Classe',
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {row.nome}
                  {row.encerrada ? <Pill>encerrada</Pill> : null}
                </span>
              ),
            },
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => CLASS_KIND_LABELS[row.tipo] ?? row.tipo,
            },
            {
              key: 'isin',
              header: 'ISIN',
              render: (row) => row.identificadores.find((i) => i.tipo === 'isin')?.valor ?? '—',
            },
            {
              key: 'vigencia',
              header: 'Vigência',
              numeric: true,
              render: (row) =>
                `${formatDate(row.vigente_desde)}${row.vigente_ate ? ` a ${formatDate(row.vigente_ate)}` : ''}`,
            },
          ]}
        />
      </PanelSection>
    </div>
  );
}
