'use client';

import { useState } from 'react';

import { BarChart } from '@/shared/components/ui/BarChart';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatMillions, formatNumber } from '@/shared/utils/format';

import { getPaymentsSeries } from '../services/upload.service';
import { coverageText, receiptGroups, vintageGroups } from '../utils/uploadView';

const ALL = '__todos__';

const loadSeries = (key: string) => {
  const vehicle = key.split('|')[0];
  return getPaymentsSeries(vehicle === ALL ? null : vehicle);
};

const RECEIPT_SERIES = [{ key: 'recebido', label: 'Recebido no mês' }];
const VINTAGE_SERIES = [
  { key: 'pago', label: 'Pago' },
  { key: 'em_aberto', label: 'Em aberto' },
];

/**
 * Recebimentos por mês e rastro de inadimplência por safra de vencimento, do arquivo de pagamentos
 * (Operação › Monitoramento › CCIs). A tela lê as séries prontas do servidor; o mês sem dado aparece
 * como lacuna (`*`), nunca como zero, e a cobertura diz quais meses faltam.
 */
export function CreditCashPanel({ refresh }: { refresh: number }) {
  const [vehicle, setVehicle] = useState<string>(ALL);
  const state = useRemote(`${vehicle}|${refresh}`, loadSeries);

  if (state?.status === 'loading') return <LoadingSkeleton variant="figures" rows={1} />;
  if (state?.status === 'error') {
    // Sem nenhum pagamento ainda não é falha: o painel só pede o primeiro arquivo.
    if (state.code === 'VEICULO_SEM_DADO') {
      return <EmptyState title="Sem pagamentos deste veículo">Escolha outro veículo.</EmptyState>;
    }
    return <ErrorState code={state.code}>{state.message}</ErrorState>;
  }
  if (state?.status !== 'ready') return null;

  const series = state.data;
  if (series.veiculos.length === 0) {
    return (
      <EmptyState title="Recebimentos e rastro de inadimplência">
        Ainda não há pagamentos guardados. Envie o arquivo de pagamentos (por parcela ou mensal por
        veículo) e o painel mostra o recebido por mês e a inadimplência por safra.
      </EmptyState>
    );
  }

  const { recebimentos, rastro, cobertura } = series;
  const withGaps = recebimentos.pontos.some((point) => !point.conhecido);

  return (
    <div className="flex flex-col gap-6">
      {series.veiculos.length > 1 ? (
        <FilterChips<string>
          label="Veículo"
          value={vehicle}
          onChange={setVehicle}
          options={[
            { id: ALL, label: 'Todos os veículos' },
            ...series.veiculos.map((name) => ({ id: name, label: name })),
          ]}
        />
      ) : null}

      <section
        aria-label="Recebimentos por mês"
        className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-6 shadow-level-1"
      >
        <h3 className="text-heading-md text-ink-heading">Recebimentos por mês</h3>
        <p className="tnum text-body-md text-ink-secondary">
          {recebimentos.media === null
            ? 'Sem média: nenhum mês apurado.'
            : `Média dos últimos ${formatNumber(recebimentos.media_sobre_meses)} meses apurados: ${formatCurrency(recebimentos.media)}`}
        </p>
        <BarChart
          series={RECEIPT_SERIES}
          groups={receiptGroups(series)}
          label="Valor recebido por mês, em reais"
          formatTick={(value) => formatMillions(value)}
          formatValue={(value) => formatCurrency(value)}
        />
        {withGaps ? (
          <p className="text-caption text-ink-mute">
            * Mês sem dado no arquivo de pagamentos: não é “nada recebido”, é mês não apurado.
          </p>
        ) : null}
      </section>

      {rastro.pontos.length > 0 ? (
        <section
          aria-label="Rastro de inadimplência por safra"
          className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-6 shadow-level-1"
        >
          <h3 className="text-heading-md text-ink-heading">Rastro de inadimplência por safra</h3>
          <p className="text-body-md text-ink-secondary">
            Do que venceu em cada mês, quanto já foi pago e quanto segue em aberto.
          </p>
          <BarChart
            series={VINTAGE_SERIES}
            groups={vintageGroups(series)}
            label="Valor vencido por mês, dividido em pago e em aberto"
            formatTick={(value) => formatMillions(value)}
            formatValue={(value) => formatCurrency(value)}
            netLabel="Vencido no mês"
          />
        </section>
      ) : null}

      <section
        aria-label="Cobertura do histórico de pagamentos"
        className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4"
      >
        <h3 className="text-heading-md text-ink-heading">Cobertura do histórico</h3>
        <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
          {cobertura.map((row) => (
            <li key={row.veiculo}>
              <span className="font-medium text-ink">{row.veiculo}</span>:{' '}
              <span className="tnum">{coverageText(row)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
