import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency } from '@/shared/utils/format';

import type {
  StressByCategory,
  StressByAssetClass,
  StressLoss,
  StressResult,
} from '../schemas/risk.schemas';
import { formatPct, signedCurrency, signedPct } from '../utils/risk';

export interface FundStressSectionProps {
  stress: StressResult[];
}

function ScenarioBlock({ item }: { item: StressResult }) {
  const without = item.sem_choque;
  return (
    <article
      aria-label={`Cenário ${item.cenario}`}
      className="flex flex-col gap-3 rounded-md border border-hairline p-4"
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h5 className="text-body-md font-medium text-ink-heading">{item.cenario}</h5>
        <span className="tnum text-heading-md text-ink-heading">
          {signedCurrency(item.resultado)}
        </span>
        <span className="tnum text-body-md text-ink-secondary">
          {signedPct(item.resultado_pct_pl)} do PL
        </span>
      </header>

      <DataTable<StressByCategory>
        caption={`Resultado do cenário ${item.cenario} por categoria`}
        rows={item.por_categoria}
        getRowKey={(row) => row.categoria}
        maxHeight={280}
        emptyMessage="Nenhuma categoria atingida pelo cenário."
        columns={[
          {
            key: 'categoria',
            header: 'Categoria',
            render: (row) => row.categoria_nome ?? row.categoria,
          },
          {
            key: 'choque',
            header: 'Choque',
            numeric: true,
            render: (row) => signedPct(row.choque_pct),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
          {
            key: 'resultado',
            header: 'Resultado',
            numeric: true,
            render: (row) => signedCurrency(row.resultado),
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <DataTable<StressByAssetClass>
          caption={`Resultado do cenário ${item.cenario} por classe de ativo`}
          rows={item.por_classe_ativo}
          getRowKey={(row) => row.classe_ativo}
          maxHeight={240}
          emptyMessage="Nenhuma classe de ativo atingida."
          columns={[
            {
              key: 'classe_ativo',
              header: 'Classe de ativo',
              render: (row) => row.classe_ativo_nome ?? row.classe_ativo,
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'resultado',
              header: 'Resultado',
              numeric: true,
              render: (row) => signedCurrency(row.resultado),
            },
          ]}
        />
        <DataTable<StressLoss>
          caption={`Maiores perdas do cenário ${item.cenario}`}
          rows={item.maiores_perdas}
          getRowKey={(row) => row.chave}
          maxHeight={240}
          emptyMessage="Nenhuma perda."
          columns={[
            { key: 'nome', header: 'Maiores perdas', render: (row) => row.nome },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'resultado',
              header: 'Resultado',
              numeric: true,
              render: (row) => signedCurrency(row.resultado),
            },
          ]}
        />
      </div>

      {without ? (
        <p className="tnum text-body-md text-ink-secondary">
          Sem choque: {formatCurrency(without.valor)} ({formatPct(without.pct_pl)} do PL). O cenário
          não diz nada sobre esta parte da carteira.
        </p>
      ) : null}
    </article>
  );
}

/** O resultado de cada cenário vigente na carteira do fundo; perda leva o sinal, não a cor. */
export function FundStressSection({ stress }: FundStressSectionProps) {
  return (
    <section aria-label="Stress" className="flex flex-col gap-3">
      <h4 className="text-heading-md text-ink-heading">Stress</h4>
      {stress.length === 0 ? (
        <p className="text-body-md text-ink-mute">
          Nenhum cenário de stress cadastrado. Cadastre na aba Cenários e avalie de novo.
        </p>
      ) : (
        stress.map((item) => <ScenarioBlock key={item.cenario_id} item={item} />)
      )}
    </section>
  );
}
