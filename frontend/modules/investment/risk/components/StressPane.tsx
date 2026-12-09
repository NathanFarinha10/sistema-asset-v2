'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { formatNumber } from '@/shared/utils/format';

import type { HouseAssetClass, RiskOverview } from '../schemas/risk.schemas';
import {
  formatPct,
  fundsInScenario,
  pickScenarioId,
  signedCurrency,
  signedPct,
  type FundStress,
} from '../utils/risk';

import { Item } from './Item';

export interface StressPaneProps {
  overview: RiskOverview;
  /** O `?cenario=` da URL; se não existir mais, vale o primeiro da casa. */
  scenarioParam: string | null;
  go: (change: Record<string, string | null>) => void;
}

/** O cenário escolhido na carteira inteira: total da casa, por classe de ativo e por fundo. */
export function StressPane({ overview, scenarioParam, go }: StressPaneProps) {
  const scenarioId = pickScenarioId(overview.casa, scenarioParam);
  const house = overview.casa.find((item) => item.cenario_id === scenarioId) ?? null;

  if (!house || scenarioId === null) {
    return (
      <p className="text-body-md text-ink-mute">
        Nenhum cenário de stress cadastrado. Cadastre na aba Cenários e avalie de novo.
      </p>
    );
  }

  const funds = fundsInScenario(overview.fundos, scenarioId);

  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-sm">
        <Field label="Cenário">
          <Select value={scenarioId} onChange={(event) => go({ cenario: event.target.value })}>
            {overview.casa.map((item) => (
              <option key={item.cenario_id} value={item.cenario_id}>
                {item.cenario}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <section aria-label="Total da casa no cenário" className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Total da casa</h4>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Item term="Resultado">{signedCurrency(house.resultado)}</Item>
          <Item term="Em % do PL">{signedPct(house.resultado_pct_pl)}</Item>
          <Item term="Fundos no cenário">{formatNumber(house.fundos)}</Item>
        </dl>
        <p className="text-caption text-ink-mute">
          Negativo é perda. O resultado vem da última avaliação gravada de cada fundo.
        </p>
      </section>

      <section aria-label="Resultado por classe de ativo" className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Por classe de ativo</h4>
        <DataTable<HouseAssetClass>
          caption={`Resultado do cenário ${house.cenario} por classe de ativo`}
          rows={house.por_classe_ativo}
          getRowKey={(row) => row.classe_ativo}
          maxHeight={320}
          emptyMessage="Nenhuma classe de ativo atingida pelo cenário."
          columns={[
            {
              key: 'classe_ativo',
              header: 'Classe de ativo',
              render: (row) => row.classe_ativo_nome ?? row.classe_ativo,
            },
            {
              key: 'resultado',
              header: 'Resultado',
              numeric: true,
              render: (row) => signedCurrency(row.resultado),
            },
          ]}
        />
      </section>

      <section aria-label="Resultado por fundo" className="flex flex-col gap-3">
        <h4 className="text-heading-md text-ink-heading">Por fundo</h4>
        <DataTable<FundStress>
          caption={`Resultado do cenário ${house.cenario} por fundo, do pior para o melhor`}
          rows={funds}
          getRowKey={(row) => row.fundId}
          onRowClick={(row) => go({ aba: null, fundo: row.fundId })}
          maxHeight={420}
          emptyMessage="Nenhum fundo avaliado neste cenário."
          columns={[
            { key: 'fundo', header: 'Fundo', render: (row) => row.fund },
            {
              key: 'resultado',
              header: 'Resultado',
              numeric: true,
              render: (row) => signedCurrency(row.stress.resultado),
            },
            {
              key: 'pct',
              header: '% do PL',
              numeric: true,
              render: (row) => signedPct(row.stress.resultado_pct_pl),
            },
            {
              key: 'semchoque',
              header: 'Sem choque',
              numeric: true,
              render: (row) => formatPct(row.stress.sem_choque?.pct_pl),
            },
          ]}
        />
        <p className="text-caption text-ink-mute">
          Clique num fundo para abrir o detalhe dele na aba Fundos. Sem choque é a parte da carteira
          que o cenário não atinge, em % do PL.
        </p>
      </section>
    </div>
  );
}
