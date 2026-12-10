'use client';

import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundAnalysis } from '../schemas/funds.schemas';
import { coverageLabel, pct, type PortfolioSection } from '../utils/analysisView';

/**
 * As seções da Análise › Composição que dependem do que a carteira tem: crédito, fundos
 * investidos e imóveis, mais a concentração e a liquidez, que valem para qualquer carteira. Os
 * números vêm prontos do motor `fundAnalysis`; aqui só se lê e se formata.
 */
type Ready = NonNullable<FundAnalysis['analise']>;
type Bucket = Ready['indicadores']['por_tipo'][number];

const barItems = (buckets: Bucket[]) =>
  buckets.map((b) => ({
    key: b.chave,
    label: `${b.rotulo} (${formatNumber(b.quantidade)})`,
    value: formatCurrency(b.valor),
    pct: b.pct_pl,
  }));

export function ByTypeCard({ buckets }: { buckets: Bucket[] }) {
  return (
    <Card title="Por tipo de ativo" description="% do PL da classe, pela categoria do cadastro">
      <BarList label="Composição por tipo de ativo" items={barItems(buckets)} />
    </Card>
  );
}

export function ConcentrationCard({ analysis }: { analysis: Ready }) {
  const c = analysis.indicadores.concentracao;
  return (
    <Card title="Concentração por ativo" description="% do PL da classe, sem consolidar o emissor">
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['Maior posição', pct(c.top1_pct_pl)],
            ['5 maiores', pct(c.top5_pct_pl)],
            ['10 maiores', pct(c.top10_pct_pl)],
            ['Ativos efetivos', formatNumber(c.numero_efetivo, 1)],
          ].map(([term, value]) => (
            <div key={term} className="flex flex-col gap-1">
              <dt className="text-caption text-ink-mute">{term}</dt>
              <dd className="tnum text-heading-md text-ink-heading">{value}</dd>
            </div>
          ))}
        </dl>
        <DataTable
          caption="Maiores posições"
          rows={c.maiores}
          getRowKey={(row) => `${row.codigo ?? row.descricao}|${row.valor}`}
          density="dense"
          columns={[
            {
              key: 'ativo',
              header: 'Ativo',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.descricao}</span>
                  <span className="text-caption text-ink-mute">{row.tipo}</span>
                </span>
              ),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'pct',
              header: '% do PL',
              numeric: true,
              render: (row) => pct(row.pct_pl),
            },
          ]}
        />
      </div>
    </Card>
  );
}

export function LiquidityCard({ analysis }: { analysis: Ready }) {
  const l = analysis.indicadores.liquidez;
  return (
    <Card
      title="Liquidez imediata"
      description="Caixa, títulos públicos e o que se vende em bolsa, contra o que há a pagar"
    >
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {[
          ['Caixa', formatCurrency(l.caixa)],
          ['Títulos públicos', formatCurrency(l.titulos_publicos)],
          ['Cotas e ações listadas', formatCurrency(l.listados)],
          ['Liquidez imediata', `${formatCurrency(l.imediata)} · ${pct(l.imediata_pct_pl)}`],
          ['A pagar', formatCurrency(l.a_pagar)],
          ['Cobertura do a pagar', coverageLabel(l.cobertura)],
        ].map(([term, value]) => (
          <div key={term} className="flex flex-col gap-1">
            <dt className="text-caption text-ink-mute">{term}</dt>
            <dd className="tnum text-heading-md text-ink-heading">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function FundsCard({ analysis }: { analysis: Ready }) {
  const f = analysis.indicadores.fundos;
  if (!f) return null;
  const showManager = f.posicoes.some((p) => p.gestor);
  const showSegment = f.posicoes.some((p) => p.segmento);
  return (
    <Card
      title="Fundos investidos"
      description={`${formatNumber(f.quantidade)} fundos · ${pct(f.pct_pl)} do PL · ${pct(f.listados_pct_fundos)} em cotas listadas (${formatCurrency(f.listados_valor)}) e ${formatCurrency(f.nao_listados_valor)} em cotas não listadas`}
    >
      <div className="flex flex-col gap-6">
        <DataTable
          caption="Fundos investidos"
          rows={f.posicoes}
          getRowKey={(row) => `${row.codigo ?? row.descricao}|${row.valor}`}
          density="dense"
          columns={[
            {
              key: 'fundo',
              header: 'Fundo',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.descricao}</span>
                  {row.emissor && row.emissor !== row.descricao ? (
                    <span className="text-caption text-ink-mute">{row.emissor}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'negociacao',
              header: 'Negociação',
              render: (row) =>
                row.listado ? (
                  <Pill tone="neutral">Listada</Pill>
                ) : (
                  <Pill tone="tag">Não listada</Pill>
                ),
            },
            ...(showManager
              ? [
                  {
                    key: 'gestor',
                    header: 'Gestor',
                    render: (row: (typeof f.posicoes)[number]) => row.gestor ?? '—',
                  },
                ]
              : []),
            ...(showSegment
              ? [
                  {
                    key: 'segmento',
                    header: 'Segmento',
                    render: (row: (typeof f.posicoes)[number]) => row.segmento ?? '—',
                  },
                ]
              : []),
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'pct',
              header: '% do PL',
              numeric: true,
              render: (row) => pct(row.pct_pl),
            },
          ]}
        />
        {f.sem_gestor > 0 ? (
          <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
            {f.sem_gestor === f.quantidade
              ? 'Nenhum fundo investido tem gestor na ficha do cadastro'
              : `${formatNumber(f.sem_gestor)} de ${formatNumber(f.quantidade)} fundos investidos sem gestor na ficha do cadastro`}
            : o agrupamento por gestor e por segmento só aparece com a ficha preenchida.
          </p>
        ) : null}
        {f.por_gestor.length > 0 || f.por_segmento.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {f.por_gestor.length > 0 ? (
              <Card title="Por gestor" description="% do PL da classe">
                <BarList label="Fundos por gestor" items={barItems(f.por_gestor)} />
              </Card>
            ) : null}
            {f.por_segmento.length > 0 ? (
              <Card title="Por segmento" description="% do PL da classe">
                <BarList label="Fundos por segmento" items={barItems(f.por_segmento)} />
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function CreditCards({ analysis }: { analysis: Ready }) {
  const credit = analysis.indicadores.credito;
  const c = analysis.composicao;
  if (!credit) return null;
  const d = credit.devedores;
  const rated = credit.por_rating.some((b) => b.chave !== 'Sem rating');
  return (
    <>
      <Card
        title="Maiores devedores"
        description="% do PL da classe, pelo devedor da ficha de cada ativo no cadastro"
      >
        <div className="flex flex-col gap-4">
          {d.maiores.length > 0 ? (
            <DataTable
              caption="Maiores devedores"
              rows={d.maiores}
              getRowKey={(row) => row.chave}
              density="dense"
              columns={[
                {
                  key: 'devedor',
                  header: 'Devedor',
                  render: (row) => (
                    <span className="flex flex-col">
                      <span>{row.nome}</span>
                      {row.cnpj ? (
                        <span className="tnum text-caption text-ink-mute">
                          {formatCnpj(row.cnpj)}
                        </span>
                      ) : null}
                    </span>
                  ),
                },
                {
                  key: 'ativos',
                  header: 'Ativos',
                  numeric: true,
                  render: (row) => formatNumber(row.ativos),
                },
                {
                  key: 'valor',
                  header: 'Valor',
                  numeric: true,
                  render: (row) => formatCurrency(row.valor),
                },
                {
                  key: 'pct',
                  header: '% do PL',
                  numeric: true,
                  render: (row) => pct(row.pct_pl),
                },
              ]}
            />
          ) : null}
          {d.sem_devedor.quantidade > 0 ? (
            <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
              {d.maiores.length === 0
                ? 'Nenhum ativo de crédito tem devedor no cadastro. '
                : `${formatNumber(d.sem_devedor.quantidade)} ativo(s) de crédito, ${formatCurrency(d.sem_devedor.valor)}, estão fora da lista por não terem devedor no cadastro. `}
              Preencha “Devedor ou cedente” na ficha do ativo, em Partes.
            </p>
          ) : null}
        </div>
      </Card>
      {c.credito.maiores_pdd.length > 0 ? (
        <Card title="Relatório de PDD" description="As 10 posições com maior provisão">
          <DataTable
            caption="Posições com maior PDD"
            rows={c.credito.maiores_pdd}
            getRowKey={(row) => `${row.descricao}|${row.valor}`}
            density="dense"
            columns={[
              { key: 'ativo', header: 'Ativo', render: (row) => row.descricao },
              { key: 'emissor', header: 'Emissor', render: (row) => row.emissor ?? '—' },
              {
                key: 'valor',
                header: 'Valor',
                numeric: true,
                render: (row) => formatCurrency(row.valor),
              },
              {
                key: 'pct',
                header: '% provisão',
                numeric: true,
                render: (row) => pct(row.pct_provisao),
              },
              {
                key: 'pdd',
                header: 'PDD',
                numeric: true,
                render: (row) => formatCurrency(row.provisao),
              },
              {
                key: 'venc',
                header: 'Vencimento',
                numeric: true,
                render: (row) => formatDate(row.vencimento),
              },
            ]}
          />
        </Card>
      ) : null}
      {rated ? (
        <Card title="Por rating" description="% do PL da classe, pela nota da ficha no cadastro">
          <BarList label="Crédito por rating" items={barItems(credit.por_rating)} />
        </Card>
      ) : null}
    </>
  );
}

function RealEstateCard({ analysis }: { analysis: Ready }) {
  const r = analysis.indicadores.imoveis;
  if (!r) return null;
  return (
    <Card
      title="Imóveis por empreendimento"
      description={`${formatNumber(r.unidades)} unidades · ${pct(r.pct_pl)} do PL, pelo empreendimento da ficha de cada unidade`}
    >
      <DataTable
        caption="Imóveis por empreendimento"
        rows={r.por_empreendimento}
        getRowKey={(row) => row.chave}
        density="dense"
        columns={[
          {
            key: 'empreendimento',
            header: 'Empreendimento',
            render: (row) => (
              <span className="flex flex-col">
                <span>{row.rotulo}</span>
                {row.cidades.length > 0 ? (
                  <span className="text-caption text-ink-mute">{row.cidades.join(', ')}</span>
                ) : null}
              </span>
            ),
          },
          {
            key: 'unidades',
            header: 'Unidades',
            numeric: true,
            render: (row) => formatNumber(row.unidades),
          },
          {
            key: 'area',
            header: 'Área (m²)',
            numeric: true,
            render: (row) => (row.area > 0 ? formatNumber(row.area, 0) : '—'),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
          {
            key: 'pct',
            header: '% do PL',
            numeric: true,
            render: (row) => pct(row.pct_pl),
          },
        ]}
      />
    </Card>
  );
}

/** A seção do perfil da carteira que a análise pediu. */
export function PortfolioSectionView({
  section,
  analysis,
}: {
  section: PortfolioSection;
  analysis: Ready;
}) {
  if (section === 'credito') return <CreditCards analysis={analysis} />;
  if (section === 'fundos') return <FundsCard analysis={analysis} />;
  return <RealEstateCard analysis={analysis} />;
}
