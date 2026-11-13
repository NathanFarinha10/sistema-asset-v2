import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { MarketClass } from '../schemas/risk.schemas';
import { formatPct, signedPct } from '../utils/risk';

export interface MarketSectionProps {
  market: MarketClass[];
  windowDays: number;
  maxGapDays: number;
  minObservations: number;
}

function windowText(item: MarketClass): string | null {
  if (!item.janela?.de || !item.janela.ate) return null;
  return `${formatDate(item.janela.de)} a ${formatDate(item.janela.ate)}`;
}

/** Risco de mercado por classe, lido da execução gravada: VaR, CVaR, volatilidade e queda. */
export function MarketSection({
  market,
  windowDays,
  maxGapDays,
  minObservations,
}: MarketSectionProps) {
  const calculated = market.filter((item) => item.calculado);
  const notCalculated = market.filter((item) => !item.calculado);
  return (
    <section aria-label="Mercado por classe" className="flex flex-col gap-3">
      <h4 className="text-heading-md text-ink-heading">Mercado por classe</h4>
      <p className="max-w-3xl text-body-md text-ink-secondary">
        Janela de {windowDays} dias úteis da cota ajustada por eventos; retorno que atravessa lacuna
        de mais de {maxGapDays} dias úteis fica de fora; mínimo de {minObservations} retornos.
      </p>
      <DataTable<MarketClass>
        caption="Volatilidade, VaR, CVaR, pior dia e queda máxima por classe do fundo"
        rows={calculated}
        getRowKey={(item) => item.classe_id}
        maxHeight={320}
        emptyMessage="Nenhuma classe com risco de mercado calculado."
        columns={[
          { key: 'classe', header: 'Classe', render: (item) => item.classe ?? item.classe_id },
          { key: 'janela', header: 'Janela', numeric: true, render: windowText },
          {
            key: 'obs',
            header: 'Observações',
            numeric: true,
            render: (item) => formatNumber(item.observacoes),
          },
          {
            key: 'lacunas',
            header: 'Lacunas fora',
            numeric: true,
            render: (item) => formatNumber(item.lacunas_fora),
          },
          {
            key: 'vold',
            header: 'Vol. diária',
            numeric: true,
            render: (item) => formatPct(item.vol_diaria_pct, 2),
          },
          {
            key: 'vola',
            header: 'Vol. anual',
            numeric: true,
            render: (item) => formatPct(item.vol_anual_pct, 2),
          },
          {
            key: 'vh95',
            header: 'VaR hist. 95%',
            numeric: true,
            render: (item) => formatPct(item.var_hist_95_pct, 2),
          },
          {
            key: 'vh99',
            header: 'VaR hist. 99%',
            numeric: true,
            render: (item) => formatPct(item.var_hist_99_pct, 2),
          },
          {
            key: 'vp95',
            header: 'VaR param. 95%',
            numeric: true,
            render: (item) => formatPct(item.var_param_95_pct, 2),
          },
          {
            key: 'vp99',
            header: 'VaR param. 99%',
            numeric: true,
            render: (item) => formatPct(item.var_param_99_pct, 2),
          },
          {
            key: 'cvar',
            header: 'CVaR 95%',
            numeric: true,
            render: (item) => formatPct(item.cvar_95_pct, 2),
          },
          {
            key: 'varbrl',
            header: 'VaR 95% em R$',
            numeric: true,
            render: (item) => formatCurrency(item.var_hist_95_brl),
          },
          {
            key: 'pior',
            header: 'Pior dia',
            numeric: true,
            render: (item) =>
              item.pior_dia
                ? `${formatDate(item.pior_dia.data)} · ${signedPct(item.pior_dia.retorno_pct, 2)}`
                : null,
          },
          {
            key: 'dd',
            header: 'Queda máxima na janela',
            numeric: true,
            render: (item) => signedPct(item.drawdown_max_pct, 2),
          },
        ]}
      />
      {notCalculated.length > 0 ? (
        <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
          {notCalculated.map((item) => (
            <li key={item.classe_id}>
              <span className="font-medium text-ink">{item.classe ?? item.classe_id}:</span>{' '}
              {item.nota ?? 'risco de mercado não calculado.'}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
