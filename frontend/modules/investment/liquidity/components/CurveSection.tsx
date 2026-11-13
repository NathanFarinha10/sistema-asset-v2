import { DataTable } from '@/shared/components/ui/DataTable';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency } from '@/shared/utils/format';

import type { CurveStep, LiquidityCurve } from '../schemas/liquidity.schemas';
import { formatPct, fullLiquidityText, stepLabel } from '../utils/liquidity';

import { DisbursementCurve } from './DisbursementCurve';

export interface CurveSectionProps {
  curve: LiquidityCurve;
  fundName: string;
  horizon: number;
  tickDays: number[];
  seal: DataStatus;
}

/** A curva de desmonte, os degraus em tabela e o ilíquido: tudo lido do resultado gravado. */
export function CurveSection({ curve, fundName, horizon, tickDays, seal }: CurveSectionProps) {
  const illiquid = curve.iliquido;
  return (
    <section aria-label="Curva de desmonte" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-heading-md text-ink-heading">Curva de desmonte</h4>
        <StatusSeal status={seal} />
      </div>

      <DisbursementCurve
        points={curve.pontos}
        horizon={horizon}
        tickDays={tickDays}
        fundName={fundName}
      />

      <DataTable<CurveStep>
        caption="Degraus da curva de desmonte"
        rows={curve.degraus}
        getRowKey={(step) => String(step.dias)}
        maxHeight={320}
        emptyMessage="Sem degraus gravados."
        columns={[
          { key: 'dias', header: 'Prazo', numeric: true, render: (step) => stepLabel(step.dias) },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (step) => formatCurrency(step.valor),
          },
          {
            key: 'pl',
            header: '% do PL',
            numeric: true,
            render: (step) => formatPct(step.pct_pl),
          },
          {
            key: 'ativos',
            header: '% dos ativos',
            numeric: true,
            render: (step) => formatPct(step.pct_ativos),
          },
        ]}
      />

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="micro-cap text-ink-mute">Ilíquido</dt>
          <dd className="tnum text-body-md text-ink">
            {illiquid
              ? `${formatCurrency(illiquid.valor)} · ${formatPct(illiquid.pct_ativos)} dos ativos · ${formatPct(illiquid.pct_pl)} do PL`
              : '—'}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="micro-cap text-ink-mute">Liquidez total</dt>
          <dd className="tnum text-body-md text-ink">
            {fullLiquidityText(curve.liquidez_total_em)}
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="micro-cap text-ink-mute">Ativos</dt>
          <dd className="tnum text-body-md text-ink">{formatCurrency(curve.ativos)}</dd>
        </div>
      </dl>

      <p className="text-caption text-ink-mute">
        Os percentuais da curva são sobre os ativos, não sobre o PL. A coluna % do PL pode passar de
        100% quando o arquivo traz mais ativos que o PL.
      </p>
    </section>
  );
}
