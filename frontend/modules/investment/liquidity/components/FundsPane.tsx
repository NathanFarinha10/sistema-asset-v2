'use client';

import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { FundRow, LiquidityOverview } from '../schemas/liquidity.schemas';
import {
  coverageChip,
  formatPct,
  pressureChip,
  sortFunds,
  stepAt,
  stepLabel,
} from '../utils/liquidity';

import { FundDetail } from './FundDetail';
import { ToneBadge } from './ToneBadge';

export interface FundsPaneProps {
  overview: LiquidityOverview;
  seal: DataStatus;
  selectedId: string;
  canWrite: boolean;
  version: number;
  go: (change: Record<string, string | null>) => void;
  onChanged: () => void;
}

function CoverageCell({ row }: { row: FundRow }) {
  const chip = coverageChip(row.ultima_execucao?.resultado.cobertura);
  return <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge>;
}

function PressureCell({ row }: { row: FundRow }) {
  const chip = pressureChip(row.ultima_execucao?.resultado.pressao.sob_pressao);
  return chip ? <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge> : null;
}

/** Uma linha por fundo, com os degraus em % do PL; a linha aberta mostra o detalhe abaixo. */
export function FundsPane({
  overview,
  seal,
  selectedId,
  canWrite,
  version,
  go,
  onChanged,
}: FundsPaneProps) {
  const rows = sortFunds(overview.fundos);
  const selected = rows.find((row) => row.fundo_id === selectedId) ?? null;

  const stepColumns: DataTableColumn<FundRow>[] = overview.degraus.map((days) => ({
    key: `d${days}`,
    header: stepLabel(days),
    numeric: true,
    render: (row) => {
      const step = row.ultima_execucao
        ? stepAt(row.ultima_execucao.resultado.curva.degraus, days)
        : null;
      return step ? formatPct(step.pct_pl) : null;
    },
  }));

  return (
    <div className="flex flex-col gap-4">
      <DataTable<FundRow>
        caption="Liquidável por prazo em % do PL (D0 a D+360); ilíquido em % dos ativos"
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
            key: 'caixa',
            header: 'Caixa de hoje',
            numeric: true,
            render: (row) => {
              const curve = row.ultima_execucao?.resultado.curva;
              if (!curve || curve.caixa_de_hoje === null || curve.caixa_de_hoje === undefined) {
                return null;
              }
              return (
                <span className="inline-flex items-center gap-2">
                  {formatCurrency(curve.caixa_de_hoje)}
                  {curve.origem_do_caixa === 'manual' ? <Pill>manual</Pill> : null}
                </span>
              );
            },
          },
          ...stepColumns,
          {
            key: 'iliquido',
            header: 'Ilíquido',
            numeric: true,
            render: (row) => {
              const illiquid = row.ultima_execucao?.resultado.curva.iliquido;
              return illiquid ? formatPct(illiquid.pct_ativos) : null;
            },
          },
          { key: 'cobertura', header: 'Cobertura', render: (row) => <CoverageCell row={row} /> },
          { key: 'pressao', header: 'Pressão', render: (row) => <PressureCell row={row} /> },
        ]}
      />

      {selected ? (
        <FundDetail
          key={selected.fundo_id}
          fundId={selected.fundo_id}
          canWrite={canWrite}
          version={version}
          horizon={overview.horizonte_dias}
          tickDays={overview.degraus}
          seal={seal}
          onClose={() => go({ fundo: null })}
          onChanged={onChanged}
        />
      ) : (
        <p className="text-caption text-ink-mute">
          Clique num fundo para ver a curva de desmonte, a cobertura de resgate, o caixa do passivo
          e a política de caixa.
        </p>
      )}
    </div>
  );
}
