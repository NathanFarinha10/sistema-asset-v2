'use client';

import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { cn } from '@/shared/utils/cn';
import { formatCurrency, formatDate, formatNumber, formatPercent } from '@/shared/utils/format';

import type { Projection } from '../schemas/product.schemas';
import { CLASS_KIND_LABELS, DRE_LINES, pct, yearlyMilestones } from '../utils/productView';

/**
 * O resultado do motor de viabilidade: os números-chave, as classes, a DRE somada do horizonte e
 * a evolução ano a ano. Tudo vem pronto da API; a tela só formata.
 */
export function ProjectionView({ projection }: { projection: Projection }) {
  const s = projection.resumo;
  const dre = projection.dre_do_horizonte;
  const milestones = yearlyMilestones(projection);
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'PL final',
            value: formatCurrency(s.pl_final),
            context: `captado ${formatCurrency(s.total_captado)}`,
          },
          { label: 'TIR do fundo', value: pct(s.tir_fundo_aa, true) },
          {
            label: 'Retorno',
            value: pct(s.retorno_aa, true),
            context: `${pct(s.retorno_acumulado)} acumulado · ${s.indice} ${pct(s.indice_acumulado)}`,
          },
          {
            label: 'Subordinação final',
            value: `${formatNumber(s.subordinacao_final_pct, 2)}%`,
            context: 'mezanino + subordinada ÷ PL',
          },
          {
            label: 'Distribuído',
            value: formatCurrency(s.total_distribuido),
          },
        ]}
      />

      <Card title="Classes" padded>
        <DataTable
          caption="Resultado por classe"
          rows={s.classes}
          getRowKey={(row) => row.id}
          columns={[
            {
              key: 'nome',
              header: 'Classe',
              render: (row) => (
                <span>
                  {row.nome}
                  {(CLASS_KIND_LABELS[row.tipo] ?? row.tipo) !== row.nome ? (
                    <span className="ml-2 text-caption text-ink-mute">
                      {CLASS_KIND_LABELS[row.tipo] ?? row.tipo}
                    </span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'meta',
              header: 'Meta',
              render: (row) =>
                row.indice === 'PRE'
                  ? `${formatNumber(row.spread_meta, 2)}% a.a.`
                  : `${row.indice} + ${formatNumber(row.spread_meta, 2)}%`,
            },
            {
              key: 'cota',
              header: 'Cota final',
              numeric: true,
              render: (row) => formatNumber(row.cota_final, 2),
            },
            {
              key: 'retorno',
              header: 'Retorno a.a.',
              numeric: true,
              render: (row) => pct(row.retorno_aa),
            },
            {
              key: 'spread',
              header: 'Spread realizado',
              numeric: true,
              render: (row) => `${formatNumber(row.spread_realizado * 100, 2)} p.p.`,
            },
            { key: 'tir', header: 'TIR a.a.', numeric: true, render: (row) => pct(row.tir_aa) },
          ]}
        />
        <p className="mt-3 text-caption text-ink-mute">
          A TIR da classe sai um pouco acima do retorno a.a. porque o aporte é descontado como do
          fim do mês 1 (convenção do motor, herdada do sistema anterior).
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="DRE do horizonte" padded>
          <dl className="flex flex-col">
            {DRE_LINES.filter((line) => line.strong || (dre[line.key] ?? 0) !== 0).map((line) => (
              <div
                key={line.key}
                className={cn(
                  'flex items-baseline justify-between gap-4 border-b border-hairline py-1.5 text-body-md',
                  line.strong ? 'font-medium text-ink-heading' : 'text-ink'
                )}
              >
                <dt>{line.label}</dt>
                <dd className="tnum">{formatCurrency(dre[line.key] ?? 0)}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title="Evolução" padded>
          <DataTable
            caption="Evolução ano a ano"
            rows={milestones}
            getRowKey={(row) => String(row.mes)}
            columns={[
              {
                key: 'mes',
                header: 'Mês',
                render: (row) => (
                  <span className="tnum">
                    {row.mes} <span className="text-ink-mute">· {formatDate(row.data)}</span>
                  </span>
                ),
              },
              { key: 'pl', header: 'PL', numeric: true, render: (row) => formatCurrency(row.pl) },
              {
                key: 'sub',
                header: 'Subordinação',
                numeric: true,
                render: (row) => `${formatNumber(row.subordinacao_pct, 2)}%`,
              },
              {
                key: 'indice',
                header: 'Índice do fundo',
                numeric: true,
                render: (row) => formatPercent(row.indice_fundo / 100 - 1, 2),
              },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
