import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';
import { negativeClass } from '@/shared/utils/negativeNumber';

import type { FrozenImpact } from '../schemas/trading.schemas';

const value = (n: number, unit: string) =>
  unit === 'anos' ? `${formatNumber(n, 2)} anos` : `${formatNumber(n, 2)}%`;

const LEVEL_LABELS: Record<string, string> = {
  bloqueante: 'Bloqueante',
  alerta: 'Alerta',
  info: 'Informação',
};

/**
 * O impacto congelado (pré-trade da operação ou da ata): o que a decisão viu, na data-base,
 * sem recalcular. Números prontos da API.
 */
export function ImpactTable({ impact }: { impact: FrozenImpact }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-caption text-ink-mute">
        Carteira de <span className="tnum">{formatDate(impact.baseDate)}</span>, PL{' '}
        <span className="tnum">{formatCurrency(impact.netWorthBefore)}</span>; efeito no caixa{' '}
        <span className="tnum">{formatCurrency(impact.netCashImpact)}</span>. Congelado em{' '}
        <span className="tnum">{formatDate(impact.frozenAt.slice(0, 10))}</span> (motor{' '}
        {impact.engineVersion}).
      </p>
      <table className="w-full text-body-md">
        <caption className="sr-only">Antes e depois da operação</caption>
        <thead>
          <tr className="border-b border-hairline text-left text-caption text-ink-mute">
            <th className="py-1 font-normal">Medida</th>
            <th className="py-1 text-right font-normal">Antes</th>
            <th className="py-1 text-right font-normal">Depois</th>
          </tr>
        </thead>
        <tbody>
          {impact.metrics.map((m) => (
            <tr key={m.label} className="border-b border-hairline/60">
              <td className="py-1">{m.label}</td>
              <td className={`tnum py-1 text-right ${negativeClass(value(m.before, m.unit))}`}>
                {value(m.before, m.unit)}
              </td>
              <td className={`tnum py-1 text-right ${negativeClass(value(m.after, m.unit))}`}>
                {value(m.after, m.unit)}
              </td>
            </tr>
          ))}
          {impact.compliance.map((c) => (
            <tr key={c.name} className="border-b border-hairline/60">
              <td className="py-1">
                {c.name}{' '}
                <span className="text-caption text-ink-mute">
                  ({c.source}, {c.direction === 'max' ? 'máx.' : 'mín.'}{' '}
                  <span className="tnum">{formatNumber(c.limitPct, 0)}%</span>, {c.severity})
                </span>
              </td>
              <td className="tnum py-1 text-right">{value(c.before, 'pp')}</td>
              <td className={`tnum py-1 text-right ${c.okAfter ? '' : 'text-overdue'}`}>
                {value(c.after, 'pp')}
                {c.okAfter ? '' : ' · fora'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {impact.alerts.length > 0 ? (
        <ul className="flex flex-col gap-1 text-body-md">
          {impact.alerts.map((a) => (
            <li
              key={a.id}
              className={a.level === 'bloqueante' ? 'text-overdue' : 'text-ink-secondary'}
            >
              <span className="font-medium">{LEVEL_LABELS[a.level] ?? a.level}:</span> {a.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
