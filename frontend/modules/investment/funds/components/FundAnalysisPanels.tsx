'use client';

import type { ReactNode } from 'react';

import { BarList } from '@/shared/components/ui/BarList';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundAnalysis } from '../schemas/funds.schemas';
import { getFundAnalysis } from '../services/funds.service';
import { positionStatus, SOURCE_LABELS } from '../utils/fundView';

/**
 * Análise › Composição e Vencimentos da classe da página (pacote pagina-fundo, regras 12 a 15).
 * Os números vêm prontos do motor `fundAnalysis`; a tela só lê e formata.
 */

const load = (key: string) => {
  const [rest, query = ''] = key.split('?');
  const [fundId, classId] = rest.split('|');
  const params = new URLSearchParams(query);
  params.set('classe', classId);
  return getFundAnalysis(fundId, params);
};

const pct = (value: number, digits = 2) => `${formatNumber(value, digits)}%`;

const PROFILE_NOTES: Record<string, string> = {
  FIDC: 'FIDC: o foco é a PDD e a concentração por emissor.',
  FII: 'FII: o foco é imóveis, CRI e cotas de outros fundos.',
  MULTIMERCADO: 'Multimercado: veja a exposição bruta, os vendidos e o aluguel.',
};

type Ready = NonNullable<FundAnalysis['analise']>;

/** Carrega a análise e cuida dos estados; `children` recebe a análise pronta. */
function AnalysisFrame({
  fundId,
  classId,
  query,
  children,
}: {
  fundId: string;
  classId: string | null;
  query: string;
  children: (analysis: Ready, data: FundAnalysis) => ReactNode;
}) {
  const remote = useRemote(classId ? `${fundId}|${classId}?${query}` : null, load);
  if (!classId) {
    return <EmptyState title="Sem classe">O fundo não tem classe viva no cadastro.</EmptyState>;
  }
  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={5} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const data = remote.data;
  if (!data.analise || !data.carteira) {
    return (
      <EmptyState title="Sem carteira até a data">
        A classe {data.classe.nome} não tem carteira até a data escolhida.
      </EmptyState>
    );
  }
  if (data.analise.linhas === 0) {
    return (
      <EmptyState title="Carteira sem ativos">
        A carteira de {formatDate(data.carteira.data)} da classe {data.classe.nome} não traz linhas
        de ativo: no fundo de várias classes, outra classe carrega a carteira.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <p className="flex flex-wrap items-center gap-2 text-caption text-ink-mute">
        <StatusSeal status={positionStatus(data.carteira)} compact />
        Carteira de {formatDate(data.carteira.data)} ·{' '}
        {SOURCE_LABELS[data.carteira.fonte] ?? data.carteira.fonte} ·{' '}
        <span className="tnum">{formatNumber(data.analise.linhas)}</span> linhas · PL{' '}
        <span className="tnum">{formatCurrency(data.carteira.pl)}</span> · motor{' '}
        {data.analise.versao}
      </p>
      {children(data.analise, data)}
    </div>
  );
}

export function FundComposition(props: { fundId: string; classId: string | null; query: string }) {
  return (
    <AnalysisFrame {...props}>
      {(a, data) => {
        const c = a.composicao;
        const memory = data.carteira?.fonte !== 'xml_anbima';
        return (
          <>
            {PROFILE_NOTES[c.perfil] ? (
              <p className="text-body-md text-ink-secondary">{PROFILE_NOTES[c.perfil]}</p>
            ) : null}
            <FiguresBand
              figures={[
                {
                  label: 'Crédito privado',
                  value: pct(c.credito.pct_pl),
                  context: `${formatCurrency(c.credito.exposicao)} do PL`,
                },
                {
                  label: 'PDD estimada',
                  value: c.credito.exposicao ? formatCurrency(c.credito.pdd_estimada) : '—',
                  context: c.credito.exposicao
                    ? `${pct(c.credito.pdd_pct_credito)} do crédito · ${pct(c.credito.provisionado_pct_credito)} do crédito com provisão`
                    : 'Sem crédito na carteira',
                },
                {
                  label: 'Maior emissor',
                  value: c.emissores.quantidade ? pct(c.emissores.maior_pct_pl) : '—',
                  context: `${formatNumber(c.emissores.quantidade)} emissores · 5 maiores ${pct(c.emissores.cinco_maiores_pct_pl)}`,
                },
                {
                  label: 'Exposição bruta',
                  value: pct(c.derivativos.exposicao_bruta_pct_pl),
                  context: 'Sem caixa e sem aluguel',
                },
              ]}
            />
            {c.lacunas.credito_sem_pdd_no_arquivo || c.lacunas.credito_sem_emissor > 0 ? (
              <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
                {c.lacunas.credito_sem_pdd_no_arquivo
                  ? `A carteira ${memory ? 'da memória de cálculo ' : ''}não traz o % de provisão do crédito: a PDD estimada não é medida aqui. `
                  : ''}
                {c.lacunas.credito_sem_emissor > 0
                  ? `${formatNumber(c.lacunas.credito_sem_emissor)} ativo(s) de crédito sem emissor ficam fora da concentração.`
                  : ''}
              </p>
            ) : null}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Por segmento" description="% do PL da classe">
                <BarList
                  label="Composição por segmento"
                  items={c.por_segmento.map((b) => ({
                    key: b.chave,
                    label: b.rotulo,
                    value: formatCurrency(b.valor),
                    pct: b.pct_pl,
                  }))}
                />
              </Card>
              <Card title="Por indexador" description="% do PL da classe">
                {c.por_indexador.length === 0 ? (
                  <p className="text-body-md text-ink-mute">A carteira não traz indexador.</p>
                ) : (
                  <BarList
                    label="Composição por indexador"
                    items={c.por_indexador.map((b) => ({
                      key: b.chave,
                      label: b.rotulo,
                      value: formatCurrency(b.valor),
                      pct: b.pct_pl,
                    }))}
                  />
                )}
              </Card>
            </div>
            {c.emissores.maiores.length > 0 ? (
              <Card title="Maiores emissores" description="% do PL da classe">
                <DataTable
                  caption="Maiores emissores"
                  rows={c.emissores.maiores}
                  getRowKey={(row) => row.cnpj}
                  density="dense"
                  columns={[
                    { key: 'nome', header: 'Emissor', render: (row) => row.nome },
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
            ) : null}
            {c.credito.maiores_pdd.length > 0 ? (
              <Card title="Relatório de PDD" description="As 10 posições com maior provisão">
                <DataTable
                  caption="Posições com maior PDD"
                  rows={c.credito.maiores_pdd}
                  getRowKey={(row) => `${row.descricao}|${row.valor}`}
                  density="dense"
                  columns={[
                    {
                      key: 'ativo',
                      header: 'Ativo',
                      render: (row) => (
                        <span className="flex flex-col">
                          <span>{row.descricao}</span>
                          {row.emissor ? (
                            <span className="text-caption text-ink-mute">{row.emissor}</span>
                          ) : null}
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
            {c.derivativos.tem ? (
              <Card
                title="Vendidos, opções e aluguel"
                description={`Exposição líquida ${formatCurrency(c.derivativos.exposicao_liquida)} · vendido ${formatCurrency(c.derivativos.vendido)} (${pct(c.derivativos.vendido_pct_pl)}, ${formatNumber(c.derivativos.vendidas)} posições) · aluguel ${formatCurrency(c.derivativos.aluguel_total)} (${pct(c.derivativos.aluguel_pct_pl)})`}
              >
                <div className="flex flex-col gap-6">
                  {c.derivativos.opcoes.length > 0 ? (
                    <DataTable
                      caption="Opções em aberto"
                      rows={c.derivativos.opcoes}
                      getRowKey={(row) => `${row.codigo ?? row.descricao}|${row.valor}`}
                      density="dense"
                      columns={[
                        {
                          key: 'cod',
                          header: 'Opção',
                          render: (row) => row.codigo ?? row.descricao,
                        },
                        {
                          key: 'base',
                          header: 'Ativo-base',
                          render: (row) => row.ativo_base ?? '—',
                        },
                        { key: 'op', header: 'Lado', render: (row) => row.operacao ?? '—' },
                        {
                          key: 'strike',
                          header: 'Strike',
                          numeric: true,
                          render: (row) =>
                            row.strike === null ? '—' : formatNumber(row.strike, 2),
                        },
                        {
                          key: 'venc',
                          header: 'Vencimento',
                          numeric: true,
                          render: (row) => formatDate(row.vencimento),
                        },
                        {
                          key: 'valor',
                          header: 'Valor',
                          numeric: true,
                          render: (row) => formatCurrency(row.valor),
                        },
                      ]}
                    />
                  ) : null}
                  {c.derivativos.aluguel.length > 0 ? (
                    <DataTable
                      caption="Aluguel de ações"
                      rows={c.derivativos.aluguel}
                      getRowKey={(row) => `${row.codigo ?? row.descricao}|${row.nocional}`}
                      density="dense"
                      columns={[
                        {
                          key: 'cod',
                          header: 'Ativo',
                          render: (row) => row.codigo ?? row.descricao,
                        },
                        {
                          key: 'noc',
                          header: 'Nocional',
                          numeric: true,
                          render: (row) => formatCurrency(row.nocional),
                        },
                        {
                          key: 'taxa',
                          header: 'Taxa',
                          numeric: true,
                          render: (row) => (row.taxa === null ? '—' : pct(row.taxa)),
                        },
                        {
                          key: 'venc',
                          header: 'Vencimento',
                          numeric: true,
                          render: (row) => formatDate(row.vencimento),
                        },
                      ]}
                    />
                  ) : null}
                </div>
              </Card>
            ) : null}
          </>
        );
      }}
    </AnalysisFrame>
  );
}

export function FundMaturities(props: { fundId: string; classId: string | null; query: string }) {
  return (
    <AnalysisFrame {...props}>
      {(a) => {
        const v = a.vencimentos;
        const withMaturity = v.faixas.some((f) => f.quantidade > 0);
        return (
          <>
            <FiguresBand
              figures={[
                {
                  label: 'Prazo médio',
                  value:
                    v.prazo_medio_dias === null ? '—' : `${formatNumber(v.prazo_medio_dias)} dias`,
                  context: 'Ponderado pelo valor, só dos não vencidos',
                },
                {
                  label: 'Taxa média',
                  value: v.taxas.manchete ?? '—',
                  context: v.taxas.manchete
                    ? 'A família de maior valor na renda fixa'
                    : 'A carteira não traz taxa utilizável',
                },
                { label: 'Vencido', value: formatCurrency(v.vencido) },
                {
                  label: 'Provisões a receber e a pagar',
                  value: `${formatCurrency(v.a_receber)} / ${formatCurrency(v.a_pagar)}`,
                  context: 'Datadas, a partir da data da carteira',
                },
              ]}
            />
            {!withMaturity ? (
              <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
                A carteira não traz vencimento ({formatCurrency(v.sem_vencimento)} sem data): cotas,
                ações e a memória de cálculo não têm vencimento no arquivo.
              </p>
            ) : null}
            {v.taxas.fora_da_media.length > 0 ? (
              <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
                Fora da taxa média por não ser taxa plausível:{' '}
                {v.taxas.fora_da_media
                  .map((e) => `${e.descricao} (${formatNumber(e.taxa, 2)}%)`)
                  .join(', ')}
                . O cupom do arquivo nem sempre é taxa.
              </p>
            ) : null}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Cronograma de vencimentos" description="% do que tem vencimento">
                <BarList
                  label="Vencimentos por faixa"
                  items={v.faixas.map((f) => ({
                    key: f.chave,
                    label: `${f.rotulo} (${formatNumber(f.quantidade)})`,
                    value: formatCurrency(f.valor),
                    pct: f.pct,
                  }))}
                />
              </Card>
              <Card title="Taxa média por indexador" description="% da renda fixa com taxa">
                {v.taxas.familias.length === 0 ? (
                  <p className="text-body-md text-ink-mute">Nenhum ativo com taxa utilizável.</p>
                ) : (
                  <BarList
                    label="Taxa média por família"
                    items={v.taxas.familias.map((f) => ({
                      key: f.familia,
                      label: `${f.rotulo} (${formatNumber(f.quantidade)})`,
                      value: formatCurrency(f.valor),
                      pct: f.pct,
                    }))}
                  />
                )}
              </Card>
            </div>
            {v.proximos.length > 0 ? (
              <Card title="Próximos vencimentos" description="Os 20 primeiros a vencer">
                <DataTable
                  caption="Próximos vencimentos"
                  rows={v.proximos}
                  getRowKey={(row) => `${row.descricao}|${row.vencimento}|${row.valor}`}
                  density="dense"
                  columns={[
                    {
                      key: 'ativo',
                      header: 'Ativo',
                      render: (row) => (
                        <span className="flex flex-col">
                          <span>{row.descricao}</span>
                          {row.emissor ? (
                            <span className="text-caption text-ink-mute">{row.emissor}</span>
                          ) : null}
                        </span>
                      ),
                    },
                    {
                      key: 'venc',
                      header: 'Vencimento',
                      numeric: true,
                      render: (row) => formatDate(row.vencimento),
                    },
                    {
                      key: 'dias',
                      header: 'Dias',
                      numeric: true,
                      render: (row) => formatNumber(row.dias),
                    },
                    {
                      key: 'valor',
                      header: 'Valor',
                      numeric: true,
                      render: (row) => formatCurrency(row.valor),
                    },
                  ]}
                />
              </Card>
            ) : null}
            {v.fluxo.length > 0 ? (
              <Card title="Provisões datadas" description="O fluxo de caixa que a carteira declara">
                <DataTable
                  caption="Provisões datadas"
                  rows={v.fluxo}
                  getRowKey={(row) => `${row.data}|${row.codigo}|${row.valor}`}
                  density="dense"
                  columns={[
                    {
                      key: 'data',
                      header: 'Data',
                      numeric: true,
                      render: (row) => formatDate(row.data),
                    },
                    { key: 'cod', header: 'Código', render: (row) => row.codigo ?? '—' },
                    {
                      key: 'sentido',
                      header: 'Sentido',
                      render: (row) =>
                        row.sentido === 'C' ? 'A receber' : row.sentido === 'D' ? 'A pagar' : '—',
                    },
                    {
                      key: 'valor',
                      header: 'Valor',
                      numeric: true,
                      render: (row) => formatCurrency(row.valor),
                    },
                  ]}
                />
              </Card>
            ) : null}
          </>
        );
      }}
    </AnalysisFrame>
  );
}
