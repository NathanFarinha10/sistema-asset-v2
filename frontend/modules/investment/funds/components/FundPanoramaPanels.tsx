'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList } from '@/shared/components/ui/FactList';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { TimeSeriesChart } from '@/shared/components/ui/TimeSeriesChart';
import {
  accountLabel,
  ANBIMA_CLASS_LABELS,
  performanceLabel,
  TARGET_AUDIENCE_LABELS,
  TAXATION_LABELS,
} from '@/shared/config/fundSheet';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCnpj,
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { FundStructure } from '../schemas/funds.schemas';
import { getFundEvolution, getFundRegistry } from '../services/funds.service';
import { CLASS_KIND_LABELS } from '../utils/fundView';
import {
  feeLabel,
  classIsin,
  millionsTick,
  percentLabel,
  pickEvolutionClass,
  quotaNote,
  returnLabel,
  sourceCounts,
  termPair,
} from '../utils/panoramaView';

const splitKey = (key: string) => {
  const [id, query = ''] = key.split('?');
  return [id, new URLSearchParams(query)] as const;
};
const loadEvolution = (key: string) => getFundEvolution(...splitKey(key));
const loadRegistry = (key: string) => getFundRegistry(...splitKey(key));

/**
 * Evolução do PL e da cota patrimonial da classe da página (Panorama do fundo). A classe vem da
 * barra de classes; sem ela, a primeira viva com série.
 */
export function FundEvolutionCharts({
  fundId,
  classId,
  query,
}: {
  fundId: string;
  classId: string | null;
  query: string;
}) {
  const remote = useRemote(`${fundId}?${query}`, loadEvolution);

  if (remote?.status === 'loading') {
    return <LoadingSkeleton variant="figures" rows={2} />;
  }
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;

  const chosen = classId
    ? (remote.data.classes.find((c) => c.id === classId && c.pontos.length > 0) ?? null)
    : pickEvolutionClass(remote.data.classes, null);
  if (!chosen) {
    return (
      <EmptyState title="Sem carteira até a data">
        A evolução aparece quando entra a primeira carteira desta classe (XML do administrador ou
        memória de cálculo).
      </EmptyState>
    );
  }

  const first = chosen.pontos[0];
  const last = chosen.pontos[chosen.pontos.length - 1];
  const period = `de ${formatDate(first.data)} a ${formatDate(last.data)}`;
  const counts = sourceCounts(chosen.pontos);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Evolução do patrimônio líquido" description={period}>
        <TimeSeriesChart
          points={chosen.pontos.map((p) => ({ data: p.data, value: p.pl }))}
          label={`PL de ${chosen.nome}, ${period}`}
          tone="primary"
          area
          formatTick={millionsTick}
          formatValue={formatCurrency}
          valueLabel="PL"
        />
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-mute">
          {counts.official > 0 ? (
            <span className="inline-flex items-center gap-2">
              <StatusSeal status="official" compact />
              <span className="tnum">{formatNumber(counts.official)}</span> dias do administrador
            </span>
          ) : null}
          {counts.manual > 0 ? (
            <span className="inline-flex items-center gap-2">
              <StatusSeal status="manual" compact />
              <span className="tnum">{formatNumber(counts.manual)}</span> dias da memória de cálculo
            </span>
          ) : null}
        </p>
      </Card>
      <Card title="Evolução da cota patrimonial" description={period}>
        <TimeSeriesChart
          points={chosen.pontos.map((p) => ({ data: p.data, value: p.cota }))}
          label={`Cota patrimonial de ${chosen.nome}, ${period}`}
          tone="gold"
          formatTick={(value, decimals) => formatNumber(value, decimals)}
          formatValue={(value) => formatNumber(value, 8)}
          valueLabel="Cota patrimonial"
        />
        {chosen.retorno_acumulado !== null ? (
          <p className="mt-3 flex items-center gap-2 text-body-md text-ink">
            {returnLabel(chosen.pagamentos)}:{' '}
            <span className="tnum font-medium">
              {formatPercent(chosen.retorno_acumulado, 1, true)}
            </span>
            <StatusSeal status="managerial" compact />
          </p>
        ) : null}
        <p className="mt-2 text-caption text-ink-mute">{quotaNote(chosen.pagamentos)}</p>
      </Card>
    </div>
  );
}

/**
 * A estrutura de classes do fundo (pacote pagina-fundo, regra 3): cada classe viva na sua
 * última carteira, pela senioridade, e a subordinação. Os números vêm prontos do backend.
 */
export function FundStructureCard({ structure }: { structure: FundStructure }) {
  return (
    <Card
      title="Estrutura de classes e subordinação"
      description="Cada classe viva na sua última carteira, da mais sênior para a subordinada"
    >
      <div className="flex flex-col gap-4">
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Índice de subordinação', formatPercent(structure.subordinacao, 2)],
            ['Razão sênior', formatPercent(structure.razao_senior, 2)],
            [
              'Sobrecolateralização',
              structure.sobrecolateralizacao === null
                ? '—'
                : `${formatNumber(structure.sobrecolateralizacao, 4)}×`,
            ],
            ['Colchão (mezanino + subordinada)', formatCurrency(structure.colchao)],
          ].map(([term, value]) => (
            <div key={term} className="flex flex-col gap-1">
              <dt className="text-caption text-ink-mute">{term}</dt>
              <dd className="tnum text-heading-md text-ink-heading">{value}</dd>
            </div>
          ))}
        </dl>
        <DataTable
          caption="Classes do fundo pela senioridade"
          rows={structure.classes}
          getRowKey={(row) => row.id}
          density="dense"
          columns={[
            { key: 'classe', header: 'Classe', render: (row) => row.nome },
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => CLASS_KIND_LABELS[row.tipo] ?? row.tipo,
            },
            { key: 'pl', header: 'PL', numeric: true, render: (row) => formatCurrency(row.pl) },
            {
              key: 'participacao',
              header: '% do PL',
              numeric: true,
              render: (row) => formatPercent(row.participacao, 2),
            },
            {
              key: 'cota',
              header: 'Cota',
              numeric: true,
              render: (row) => formatNumber(row.cota, 8),
            },
            {
              key: 'data',
              header: 'Carteira',
              numeric: true,
              render: (row) => formatDate(row.data),
            },
          ]}
        />
        {structure.mesma_data ? null : (
          <p className="text-caption text-overdue">
            As classes estão em carteiras de datas diferentes: cada uma entra na sua última.
          </p>
        )}
        <p className="text-caption text-ink-mute">
          O tipo de cada classe vem do cadastro e muda em Cadastro › Fundos e classes. Total das
          classes vivas: {formatCurrency(structure.pl_total)}.
        </p>
      </div>
    </Card>
  );
}
function FactGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h4 className="micro-cap text-ink-mute">{title}</h4>
      {children}
    </section>
  );
}

const party = (p: { cnpj: string | null; nome: string | null } | null) =>
  p ? (p.nome ?? formatCnpj(p.cnpj)) : null;

/** O valor da ficha efetiva, marcado quando vem da classe (e não do fundo). */
function fromClass(value: ReactNode, origin: 'classe' | 'fundo') {
  if (value === null || value === undefined || value === '') return null;
  return origin === 'classe' ? (
    <span className="inline-flex items-center gap-2">
      {value}
      <span className="text-caption text-ink-mute">(da classe)</span>
    </span>
  ) : (
    value
  );
}

/**
 * A ficha do fundo (leitura), com a ficha da classe da página por cima, campo a campo
 * (pacote pagina-fundo, regra 4). A edição fica em Cadastro › Fundos e classes.
 */
export function FundSheet({
  fundId,
  classId,
  query,
}: {
  fundId: string;
  classId: string | null;
  query: string;
}) {
  const remote = useRemote(`${fundId}?${query}`, loadRegistry);
  if (remote?.status === 'loading') return <LoadingSkeleton variant="table" rows={5} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const fund = remote.data;
  const klass = fund.classes.find((c) => c.id === classId) ?? null;
  const isin = classIsin(fund, classId);
  const e = klass?.ficha_efetiva ?? null;
  const s = fund.ficha;
  const terms = e?.prazos.valor ?? fund.prazos;
  const termsOrigin = e?.prazos.origem ?? 'fundo';
  const money = (value: number | null) => (value === null ? null : formatCurrency(value));
  const multi = fund.classes.filter((c) => !c.encerrada).length > 1;

  return (
    <Card
      title="Ficha do fundo"
      description={multi && klass ? `Com a ficha da classe ${klass.nome} por cima` : undefined}
      actions={
        <Link
          href={`/cadastro/fundos?fundo=${fund.id}&ficha=ficha`}
          className="text-body-md text-primary underline-offset-2 hover:underline"
        >
          Editar no Cadastro
        </Link>
      }
    >
      <div className="grid gap-8 md:grid-cols-2 xl:grid-cols-3">
        <FactGroup title="Dados gerais">
          <FactList
            items={[
              [
                'CNPJ',
                <span key="cnpj" className="tnum">
                  {formatCnpj(fund.cnpj)}
                </span>,
              ],
              ['ISIN', isin ? <span className="tnum">{isin}</span> : null],
              ['Tipo ANBIMA', fund.tipo_anbima],
              [
                'Classe ANBIMA',
                s.classe_anbima ? (ANBIMA_CLASS_LABELS[s.classe_anbima] ?? s.classe_anbima) : null,
              ],
              ['Condomínio', fund.condominio],
              [
                'Listado',
                fund.listado === null ? null : fund.listado ? `Sim (${fund.ticker ?? '—'})` : 'Não',
              ],
              ['Início', s.inicio ? formatDate(s.inicio) : null],
            ]}
          />
        </FactGroup>
        <FactGroup title="Prestadores de serviço">
          <FactList
            items={[
              ['Administrador', party(fund.administrador)],
              ['Gestora', party(fund.gestora)],
              ['Custodiante', party(fund.custodiante)],
              ['Escriturador', party(fund.escriturador)],
              ['Auditor', party(fund.auditor)],
              ['Distribuidor', party(fund.distribuidor)],
              ['Agência de rating', party(s.agencia_rating)],
            ]}
          />
        </FactGroup>
        <FactGroup title="Taxas">
          <FactList
            items={[
              [
                'Taxa de administração',
                e
                  ? fromClass(feeLabel(e.taxa_administracao.valor), e.taxa_administracao.origem)
                  : feeLabel(fund.taxas.administracao),
              ],
              [
                'Taxa de gestão',
                e
                  ? fromClass(feeLabel(e.taxa_gestao.valor), e.taxa_gestao.origem)
                  : feeLabel(fund.taxas.gestao),
              ],
              [
                'Taxa de custódia',
                e
                  ? fromClass(feeLabel(e.taxa_custodia.valor), e.taxa_custodia.origem)
                  : feeLabel(fund.taxas.custodia),
              ],
              [
                'Taxa de performance',
                e
                  ? fromClass(performanceLabel(e.taxa_performance.valor), e.taxa_performance.origem)
                  : performanceLabel(s.taxa_performance),
              ],
              [
                'Taxa máxima de administração',
                e
                  ? fromClass(
                      feeLabel(e.taxa_maxima_administracao.valor),
                      e.taxa_maxima_administracao.origem
                    )
                  : feeLabel(s.taxa_maxima_administracao),
              ],
              [
                'Taxa de saída',
                e
                  ? fromClass(percentLabel(e.taxa_saida.valor), e.taxa_saida.origem)
                  : percentLabel(s.taxa_saida),
              ],
            ]}
          />
        </FactGroup>
        <FactGroup title="Condições">
          <FactList
            items={[
              [
                'Público-alvo',
                e
                  ? fromClass(
                      e.publico_alvo.valor
                        ? (TARGET_AUDIENCE_LABELS[e.publico_alvo.valor] ?? e.publico_alvo.valor)
                        : null,
                      e.publico_alvo.origem
                    )
                  : null,
              ],
              [
                'Tributação',
                e
                  ? fromClass(
                      e.tributacao.valor
                        ? (TAXATION_LABELS[e.tributacao.valor] ?? e.tributacao.valor)
                        : null,
                      e.tributacao.origem
                    )
                  : null,
              ],
              [
                'Cotização (aplic. / resg.)',
                fromClass(
                  termPair(terms.aplicacao_cotizacao, terms.resgate_cotizacao, terms.contagem),
                  termsOrigin
                ),
              ],
              [
                'Liquidação (aplic. / resg.)',
                fromClass(
                  termPair(terms.aplicacao_liquidacao, terms.resgate_liquidacao, terms.contagem),
                  termsOrigin
                ),
              ],
              ['Aplicação inicial mínima', money(s.minimos.aplicacao_inicial)],
              ['Movimentação mínima', money(s.minimos.movimentacao)],
              ['Saldo mínimo', money(s.minimos.saldo)],
            ]}
          />
        </FactGroup>
        <FactGroup title="Contas do fundo">
          {fund.contas.length === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhuma conta cadastrada.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-body-md">
              {fund.contas.map((a) => (
                <li key={a.id} className="flex flex-col">
                  <span className="text-ink">
                    {a.rotulo}
                    {a.principal ? (
                      <span className="text-caption text-ink-mute"> · principal</span>
                    ) : null}
                  </span>
                  <span className="tnum text-caption text-ink-mute">{accountLabel(a)}</span>
                </li>
              ))}
            </ul>
          )}
        </FactGroup>
        {(e?.observacoes.valor ?? s.observacoes) ? (
          <FactGroup title="Observações">
            <p className="text-body-md text-ink">{e?.observacoes.valor ?? s.observacoes}</p>
          </FactGroup>
        ) : null}
      </div>
    </Card>
  );
}
