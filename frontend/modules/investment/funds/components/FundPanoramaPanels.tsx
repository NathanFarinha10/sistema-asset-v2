'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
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

import type { FundDetail } from '../schemas/funds.schemas';
import { getFundEvolution, getFundRegistry } from '../services/funds.service';
import { CLASS_KIND_LABELS, isLate } from '../utils/fundView';
import {
  feeLabel,
  classIsin,
  millionsTick,
  percentLabel,
  pickEvolutionClass,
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
      </Card>
    </div>
  );
}

/**
 * As classes do fundo e a subordinação, num quadro só (pacote pagina-fundo, regras 1 a 3): cada
 * classe na sua última carteira, da mais sênior para a subordinada, com o tipo e a participação
 * no PL. Os índices vêm prontos do backend; a encerrada fica no fim, sem atraso.
 */
export function FundClassesCard({ fund }: { fund: FundDetail }) {
  const structure = fund.estrutura;
  const order = new Map((structure?.classes ?? []).map((c, index) => [c.id, index]));
  const share = new Map((structure?.classes ?? []).map((c) => [c.id, c.participacao]));
  // As vivas pela senioridade da estrutura (quando há); a encerrada fica no fim.
  const classes = [...fund.classes].sort(
    (a, b) =>
      Number(a.encerrada) - Number(b.encerrada) ||
      (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER)
  );

  return (
    <Card title="Classes e subordinação">
      <div className="flex flex-col gap-4">
        {structure ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              [
                'Índice de subordinação (mezanino + subordinada)',
                formatPercent(structure.subordinacao, 2),
              ],
              [
                'Índice de subordinação (só subordinada)',
                formatPercent(structure.subordinacao_subordinada, 2),
              ],
            ].map(([term, value]) => (
              <div key={term} className="flex flex-col gap-1">
                <dt className="text-caption text-ink-mute">{term}</dt>
                <dd className="tnum text-heading-md text-ink-heading">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <DataTable
          caption="Classes do fundo"
          rows={classes}
          getRowKey={(row) => row.id}
          density="dense"
          columns={[
            {
              key: 'classe',
              header: 'Classe',
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  {row.nome}
                  {row.encerrada ? <Pill>encerrada</Pill> : null}
                </span>
              ),
            },
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => CLASS_KIND_LABELS[row.tipo] ?? row.tipo,
            },
            {
              key: 'pl',
              header: 'PL',
              numeric: true,
              render: (row) => formatCurrency(row.ultima_carteira?.pl ?? null),
            },
            ...(structure
              ? [
                  {
                    key: 'participacao',
                    header: '% do PL',
                    numeric: true,
                    render: (row: (typeof classes)[number]) =>
                      share.has(row.id) ? formatPercent(share.get(row.id) ?? 0, 2) : '—',
                  },
                ]
              : []),
            {
              key: 'cota',
              header: 'Cota',
              numeric: true,
              render: (row) =>
                row.ultima_carteira ? formatNumber(row.ultima_carteira.cota, 8) : '—',
            },
            {
              key: 'carteira',
              header: 'Última carteira',
              numeric: true,
              render: (row) => (row.ultima_carteira ? formatDate(row.ultima_carteira.data) : '—'),
            },
            {
              key: 'dias',
              header: 'Atraso',
              numeric: true,
              render: (row) =>
                row.dias_desde === null || row.encerrada ? (
                  '—'
                ) : (
                  <span className={isLate(row.dias_desde) ? 'text-overdue' : undefined}>
                    {formatNumber(row.dias_desde)} dias
                  </span>
                ),
            },
          ]}
        />
        {structure && !structure.mesma_data ? (
          <p className="text-caption text-overdue">
            As classes estão em carteiras de datas diferentes: cada uma entra na sua última.
          </p>
        ) : null}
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
