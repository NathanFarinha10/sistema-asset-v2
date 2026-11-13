'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { FundRow, RiskOverview } from '../schemas/risk.schemas';
import {
  formatIndex,
  formatPct,
  headlineVar,
  headlineVol,
  liquidityChip,
  sortFunds,
} from '../utils/risk';

import { FundDetail } from './FundDetail';
import { ToneBadge } from './ToneBadge';

export interface FundsPaneProps {
  overview: RiskOverview;
  seal: DataStatus;
  selectedId: string;
  version: number;
  go: (change: Record<string, string | null>) => void;
}

const concentrationOf = (row: FundRow) => row.ultima_execucao?.resultado.concentracao;

function VolCell({ row }: { row: FundRow }) {
  const vol = headlineVol(row.ultima_execucao);
  if (!vol) return null;
  return (
    <span className="inline-flex flex-col items-end">
      {formatPct(vol.value, 2)}
      {vol.classes > 1 ? <span className="text-caption text-ink-mute">várias classes</span> : null}
    </span>
  );
}

function LiquidityCell({ row }: { row: FundRow }) {
  const chip = liquidityChip(row.liquidez);
  return (
    <span className="inline-flex items-center justify-end gap-2">
      {row.liquidez ? <span>{formatPct(row.liquidez.d30_pct_pl)} em D+30</span> : null}
      <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge>
    </span>
  );
}

/** Uma linha por fundo, com o risco gravado; a linha aberta mostra o detalhe abaixo. */
export function FundsPane({ overview, seal, selectedId, version, go }: FundsPaneProps) {
  const rows = sortFunds(overview.fundos);
  const selected = rows.find((row) => row.fundo_id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <DataTable<FundRow>
        caption="Risco por fundo: volatilidade, VaR, concentração, exposição e liquidez"
        rows={rows}
        getRowKey={(row) => row.fundo_id}
        selectedKey={selectedId}
        onRowClick={(row) => go({ fundo: row.fundo_id === selectedId ? null : row.fundo_id })}
        emptyMessage="Nenhum fundo cadastrado."
        columns={[
          { key: 'fundo', header: 'Fundo', render: (row) => row.fundo },
          {
            key: 'carteira',
            header: 'Carteira de',
            numeric: true,
            render: (row) => formatDate(row.ultima_execucao?.data_da_carteira),
          },
          {
            key: 'pl',
            header: 'PL',
            numeric: true,
            render: (row) => {
              const pl = row.ultima_execucao?.pl;
              if (pl === null || pl === undefined) return null;
              return (
                <span className="inline-flex items-center gap-2">
                  {formatCurrency(pl)}
                  <StatusSeal status={seal} compact />
                </span>
              );
            },
          },
          {
            key: 'vol',
            header: 'Vol. 252',
            numeric: true,
            render: (row) => <VolCell row={row} />,
          },
          {
            key: 'var',
            header: 'VaR 95% 1d',
            numeric: true,
            render: (row) => {
              const top = headlineVar(row.ultima_execucao);
              return top ? formatPct(top.value, 2) : null;
            },
          },
          {
            key: 'emissor',
            header: 'Maior emissor % PL',
            numeric: true,
            render: (row) => formatPct(concentrationOf(row)?.maior_emissor_pct),
          },
          {
            key: 'top5',
            header: 'Top 5 % PL',
            numeric: true,
            render: (row) => formatPct(concentrationOf(row)?.top5_pct),
          },
          {
            key: 'efetivos',
            header: 'Emissores efetivos',
            numeric: true,
            render: (row) => formatIndex(concentrationOf(row)?.emissores_efetivos, 1),
          },
          {
            key: 'bruta',
            header: 'Exposição bruta % PL',
            numeric: true,
            render: (row) => formatPct(row.ultima_execucao?.resultado.exposicao?.bruta_pct_pl),
          },
          {
            key: 'liquidez',
            header: 'Liquidez',
            numeric: true,
            render: (row) => <LiquidityCell row={row} />,
          },
        ]}
      />

      {selected ? (
        <FundDetail
          key={selected.fundo_id}
          fundId={selected.fundo_id}
          version={version}
          seal={seal}
          windowDays={overview.janela_dias_uteis}
          maxGapDays={overview.lacuna_maxima_dias_uteis}
          minObservations={overview.minimo_de_observacoes}
          onClose={() => go({ fundo: null })}
        />
      ) : (
        <p className="text-caption text-ink-mute">
          Clique num fundo para ver o risco de mercado por classe, a concentração, a exposição, o
          stress e a liquidez.
        </p>
      )}
    </div>
  );
}
