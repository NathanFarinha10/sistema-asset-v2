'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import type { AssetByTerm } from '../schemas/liquidity.schemas';
import { DEFAULT_ASSET_LIMIT, natureOptions, selectAssets, termLabel } from '../utils/liquidity';

export interface AssetsSectionProps {
  assets: AssetByTerm[];
}

/** Ativos por prazo: os 30 maiores até "ver todos", com filtro simples por natureza. */
export function AssetsSection({ assets }: AssetsSectionProps) {
  const [nature, setNature] = useState('');
  const [showAll, setShowAll] = useState(false);
  const selection = selectAssets(assets, nature, showAll);
  const natures = natureOptions(assets);
  const hidden = selection.total - selection.rows.length;

  return (
    <section aria-label="Ativos por prazo" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h4 className="text-heading-md text-ink-heading">Ativos por prazo</h4>
        {natures.length > 1 ? (
          <Field label="Natureza" className="w-56">
            <Select value={nature} onChange={(event) => setNature(event.target.value)}>
              <option value="">Todas</option>
              {natures.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
      </div>

      <DataTable<AssetByTerm>
        caption="Ativos da carteira e o dia em que cada um vira caixa"
        rows={selection.rows}
        getRowKey={(asset) => asset.chave}
        maxHeight={420}
        emptyMessage="Nenhum ativo nesta natureza."
        columns={[
          { key: 'nome', header: 'Ativo', render: (asset) => asset.nome },
          { key: 'natureza', header: 'Natureza', render: (asset) => asset.natureza_nome },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (asset) => formatCurrency(asset.valor),
          },
          { key: 'regra', header: 'Regra', render: (asset) => asset.regra_nome },
          {
            key: 'dia',
            header: 'Dia',
            numeric: true,
            render: (asset) => termLabel(asset.dia),
          },
          {
            key: 'iliquido',
            header: 'Ilíquido',
            numeric: true,
            render: (asset) =>
              asset.iliquido !== null && asset.iliquido !== undefined && asset.iliquido > 0
                ? formatCurrency(asset.iliquido)
                : null,
          },
        ]}
      />

      {hidden > 0 || showAll ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="tnum text-caption text-ink-mute">
            {showAll
              ? `Mostrando os ${formatNumber(selection.total)} ativos.`
              : `Mostrando os ${formatNumber(DEFAULT_ASSET_LIMIT)} maiores de ${formatNumber(selection.total)}.`}
          </p>
          <Button size="sm" variant="ghost" onClick={() => setShowAll((current) => !current)}>
            {showAll ? 'Ver só os maiores' : 'Ver todos'}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
