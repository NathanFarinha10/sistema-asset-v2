import type { ReactNode } from 'react';

import { DataTable } from '@/shared/components/ui/DataTable';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type {
  CashProjection,
  LadderEntry,
  MonthEntry,
  Pressure,
} from '../schemas/liquidity.schemas';
import { formatPct, ladderKindLabel, pressureChip } from '../utils/liquidity';

import { ToneBadge } from './ToneBadge';

export interface CashSectionProps {
  cash: CashProjection;
  pressure: Pressure;
  seal: DataStatus;
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="micro-cap text-ink-mute">{term}</dt>
      <dd className="tnum text-body-md text-ink">{children}</dd>
    </div>
  );
}

function policyText(cash: CashProjection): string {
  if (cash.politica_pct === null || cash.politica_pct === undefined) return 'sem política';
  return `${formatPct(cash.politica_pct)} = ${formatCurrency(cash.politica_valor)}`;
}

/** O caixa do passivo: a escada de resgates e entradas, o resumo por mês e a pressão. */
export function CashSection({ cash, pressure, seal }: CashSectionProps) {
  const chip = pressureChip(pressure.sob_pressao);
  return (
    <section aria-label="Caixa do passivo" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-heading-md text-ink-heading">Caixa do passivo</h4>
        <StatusSeal status={seal} />
        {chip ? <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge> : null}
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Item term="Abertura">{formatCurrency(cash.abertura)}</Item>
        <Item term="Total de resgates">{formatCurrency(cash.total_resgates)}</Item>
        <Item term="Total de entradas">{formatCurrency(cash.total_entradas)}</Item>
        <Item term="Saldo final">{formatCurrency(cash.saldo_final)}</Item>
        <Item term="Mínimo">
          {formatCurrency(cash.minimo)}
          {cash.minimo_em ? ` em ${formatDate(cash.minimo_em)}` : ''}
        </Item>
        <Item term="Mínimo em % do PL">{formatPct(cash.minimo_pct_pl)}</Item>
        <Item term="Política de caixa">{policyText(cash)}</Item>
        <Item term="Limite de caixa">
          {cash.limite_de_caixa === null || cash.limite_de_caixa === undefined
            ? 'sem política'
            : formatCurrency(cash.limite_de_caixa)}
        </Item>
        <Item term="Ruptura em">
          {cash.ruptura_em ? formatDate(cash.ruptura_em) : 'sem ruptura'}
        </Item>
      </dl>

      <div className="flex flex-col gap-1">
        {pressure.motivos.length > 0 ? (
          <ul className="list-disc pl-5 text-body-md text-ink">
            {pressure.motivos.map((reason) => (
              <li key={reason.id}>{reason.texto}</li>
            ))}
          </ul>
        ) : (
          <p className="text-body-md text-ink-mute">Nenhum motivo de pressão.</p>
        )}
        <p className="text-caption text-ink-mute">
          Critério {pressure.criterio ?? 'proposto, a confirmar'}.
        </p>
      </div>

      <DataTable<LadderEntry>
        caption="Escada de caixa: resgates e entradas previstos"
        rows={cash.escada}
        getRowKey={(entry) => entry.id}
        maxHeight={360}
        emptyMessage="Nenhum resgate nem entrada prevista."
        columns={[
          { key: 'data', header: 'Data', numeric: true, render: (e) => formatDate(e.data) },
          { key: 'rotulo', header: 'Operação', render: (e) => e.rotulo },
          {
            key: 'movimento',
            header: 'Movimento',
            numeric: true,
            render: (e) => formatCurrency(e.movimento),
          },
          { key: 'saldo', header: 'Saldo', numeric: true, render: (e) => formatCurrency(e.saldo) },
          {
            key: 'tipo',
            header: 'Tipo',
            render: (e) => (
              <span className="flex flex-wrap items-center gap-2">
                {ladderKindLabel(e.tipo)}
                {e.vencido ? <ToneBadge tone="alert">vencido</ToneBadge> : null}
              </span>
            ),
          },
        ]}
      />

      <DataTable<MonthEntry>
        caption="Resumo mensal do caixa"
        rows={cash.meses}
        getRowKey={(m) => m.mes}
        maxHeight={280}
        emptyMessage="Sem movimento previsto nos próximos meses."
        columns={[
          { key: 'mes', header: 'Mês', numeric: true, render: (m) => m.rotulo ?? m.mes },
          {
            key: 'resgates',
            header: 'Resgates',
            numeric: true,
            render: (m) => formatCurrency(m.resgates),
          },
          {
            key: 'entradas',
            header: 'Entradas',
            numeric: true,
            render: (m) => formatCurrency(m.entradas),
          },
          { key: 'saldo', header: 'Saldo', numeric: true, render: (m) => formatCurrency(m.saldo) },
        ]}
      />
    </section>
  );
}
