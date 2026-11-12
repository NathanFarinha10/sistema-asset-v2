'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatPercent } from '@/shared/utils/format';

import type {
  Investigation,
  InvestigationLine,
  InvestigationProvision,
  InvestigationSide,
  ReconciliationClass,
  ReconciliationMetric,
} from '../schemas/reconciliation.schemas';
import { getInvestigation } from '../services/reconciliation.service';
import {
  buildInvestigationQuery,
  changeLabel,
  classLabel,
  formatPrecise,
  neighborDate,
  provisionSide,
  sealFor,
  sourceLabel,
} from '../utils/reconciliation';

const loadInvestigation = (key: string) => getInvestigation(new URLSearchParams(key));

const METRIC_ID = 'pl_nao_explicado_por_preco';
const MUTED_PILL = 'bg-canvas-soft text-ink-mute';

type LineFilter = 'mudou' | 'todas';

function SideCard({ title, side }: { title: string; side: InvestigationSide }) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-heading-md text-ink-heading">{title}</h3>
        <StatusSeal status="official" />
      </div>
      <FactList
        items={[
          ['Data', <span key="d">{formatDate(side.data)}</span>],
          ['Fonte', sourceLabel(side.fonte)],
          ['PL', <span key="pl">{formatCurrency(side.pl)}</span>],
          ['Cota', <span key="c">{formatPrecise(side.cota)}</span>],
          ['Cotas', <span key="cs">{formatPrecise(side.cotas)}</span>],
          ['A receber', <span key="r">{formatCurrency(side.a_receber)}</span>],
          ['A pagar', <span key="p">{formatCurrency(side.a_pagar)}</span>],
        ]}
      />
      {side.fecha_consigo ? null : (
        <PartialDataBanner>
          Esta carteira não fecha consigo mesma: o PL do arquivo não bate com a soma das partes.
        </PartialDataBanner>
      )}
    </section>
  );
}

function Bridge({
  data,
  metric,
}: {
  data: NonNullable<Investigation['ponte']>;
  metric: ReconciliationMetric | undefined;
}) {
  const seal = metric ? sealFor(metric.selo) : null;
  return (
    <PanelSection title="Ponte do PL">
      <p className="text-body-md text-ink-mute">
        Variação do PL = efeito de preço + efeito de quantidade + Δ a receber − Δ a pagar. O que
        sobra é o resíduo.
      </p>
      <FactList
        items={[
          ['Variação do PL', <strong key="v">{formatCurrency(data.variacao_do_pl)}</strong>],
          ['Efeito de preço', formatCurrency(data.efeito_preco)],
          ['Efeito de quantidade', formatCurrency(data.efeito_quantidade)],
          ['Δ a receber', formatCurrency(data.variacao_a_receber)],
          ['Δ a pagar', formatCurrency(data.variacao_a_pagar)],
          ['Resíduo', formatCurrency(data.residuo)],
          ['Fluxo de cotistas', formatCurrency(data.fluxo_de_cotistas)],
        ]}
      />
      <div className="flex flex-col gap-1 rounded-md border border-hairline p-3">
        <span className="flex items-center gap-2 text-body-md text-ink-secondary">
          {metric?.nome ?? 'Variação do PL não explicada por preço'}
          {seal ? <StatusSeal status={seal} /> : null}
        </span>
        <span className="tnum text-heading-md text-ink-heading">
          {formatCurrency(data.nao_explicado_por_preco)} ·{' '}
          {formatPercent(data.nao_explicado_pct / 100)}
        </span>
        {metric ? <span className="text-caption text-ink-mute">{metric.definicao}</span> : null}
      </div>
    </PanelSection>
  );
}

function changePill(line: InvestigationLine) {
  const tone = line.mudanca === 'saiu' ? 'gold' : 'neutral';
  return (
    <Pill tone={tone} className={line.mudanca === 'igual' ? MUTED_PILL : undefined}>
      {changeLabel(line.mudanca)}
    </Pill>
  );
}

const range = (before: string, after: string) => `${before} → ${after}`;

function Lines({ lines }: { lines: InvestigationLine[] }) {
  const [filter, setFilter] = useState<LineFilter>('mudou');
  const rows = filter === 'mudou' ? lines.filter((line) => line.mudanca !== 'igual') : lines;
  return (
    <PanelSection title="Linhas">
      <FilterChips<LineFilter>
        label="Quais linhas mostrar"
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'mudou', label: 'Só o que mudou' },
          { id: 'todas', label: 'Todas' },
        ]}
      />
      <DataTable<InvestigationLine>
        caption="Linhas da carteira, antes e depois"
        rows={rows}
        getRowKey={(row) => row.chave}
        maxHeight={640}
        emptyMessage="Nenhuma linha mudou entre as duas carteiras."
        columns={[
          {
            key: 'nome',
            header: 'Instrumento',
            render: (row) => (
              <span className="flex flex-col">
                <span className="flex items-center gap-2">
                  {row.nome}
                  {row.instrumento_id ? null : (
                    <Pill className="bg-overdue-subdued text-overdue">sem instrumento</Pill>
                  )}
                </span>
                {row.no_arquivo !== row.nome ? (
                  <span className="text-caption text-ink-mute">no arquivo: {row.no_arquivo}</span>
                ) : null}
              </span>
            ),
          },
          { key: 'mudanca', header: 'Mudança', render: changePill },
          {
            key: 'quantidade',
            header: 'Quantidade',
            numeric: true,
            render: (row) =>
              range(formatPrecise(row.quantidade_anterior), formatPrecise(row.quantidade)),
          },
          {
            key: 'preco',
            header: 'Preço',
            numeric: true,
            render: (row) => range(formatPrecise(row.preco_anterior), formatPrecise(row.preco)),
          },
          {
            key: 'valor',
            header: 'Valor',
            numeric: true,
            render: (row) => range(formatCurrency(row.valor_anterior), formatCurrency(row.valor)),
          },
          {
            key: 'efeito_quantidade',
            header: 'Efeito de quantidade',
            numeric: true,
            render: (row) => formatCurrency(row.efeito_quantidade),
          },
          {
            key: 'efeito_preco',
            header: 'Efeito de preço',
            numeric: true,
            render: (row) => formatCurrency(row.efeito_preco),
          },
        ]}
      />
    </PanelSection>
  );
}

function Provisions({ provisions }: { provisions: InvestigationProvision[] }) {
  return (
    <PanelSection title="Provisões">
      <DataTable<InvestigationProvision>
        caption="Saldo de provisões por código e sentido"
        rows={provisions}
        getRowKey={(row) => `${row.codigo}|${row.sentido}`}
        emptyMessage="Nenhuma provisão nas duas carteiras."
        columns={[
          { key: 'codigo', header: 'Código', numeric: true, render: (row) => row.codigo },
          { key: 'sentido', header: 'Sentido', render: (row) => provisionSide(row.sentido) },
          {
            key: 'anterior',
            header: 'Anterior',
            numeric: true,
            render: (row) => formatCurrency(row.anterior),
          },
          {
            key: 'atual',
            header: 'Atual',
            numeric: true,
            render: (row) => formatCurrency(row.atual),
          },
          {
            key: 'variacao',
            header: 'Variação',
            numeric: true,
            render: (row) => formatCurrency(row.variacao),
          },
        ]}
      />
      <p className="text-caption text-ink-mute">
        Códigos do BTG, como inferidos: 21 venda a liquidar, 28 rendimento a receber, 34 taxas, 999
        outros.
      </p>
    </PanelSection>
  );
}

export interface InvestigationViewProps {
  classes: ReconciliationClass[];
  metrics: ReconciliationMetric[];
  classId: string;
  date: string | null;
  go: (change: Record<string, string | null>) => void;
}

/** A visão Investigação: duas carteiras do administrador lado a lado, para achar a causa. */
export function InvestigationView({ classes, metrics, classId, date, go }: InvestigationViewProps) {
  const key = classId ? buildInvestigationQuery(classId, date).toString() : null;
  const remote = useRemote(key, loadInvestigation);
  const data = remote?.status === 'ready' ? remote.data : null;
  const current = date ?? data?.atual.data ?? '';
  const older = data ? neighborDate(data.datas, current, 'older') : null;
  const newer = data ? neighborDate(data.datas, current, 'newer') : null;
  const metric = metrics.find((item) => item.id === METRIC_ID);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Classe" className="w-72">
          <Select
            value={classId}
            onChange={(event) => go({ classe: event.target.value || null, carteira: null })}
          >
            <option value="">Escolha a classe…</option>
            {classes.map((row) => (
              <option key={row.classe_id} value={row.classe_id}>
                {classLabel(row.fundo, row.classe)}
              </option>
            ))}
          </Select>
        </Field>
        {data ? (
          <>
            <Field label="Data da carteira" className="w-44">
              <Select
                value={current}
                onChange={(event) => go({ carteira: event.target.value || null })}
              >
                {data.datas.map((item) => (
                  <option key={item} value={item}>
                    {formatDate(item)}
                  </option>
                ))}
              </Select>
            </Field>
            <span className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                icon={<ChevronLeft size={16} />}
                aria-label="Dia anterior"
                disabled={older === null}
                onClick={() => go({ carteira: older })}
              >
                Anterior
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<ChevronRight size={16} />}
                aria-label="Próximo dia"
                disabled={newer === null}
                onClick={() => go({ carteira: newer })}
              >
                Próxima
              </Button>
            </span>
          </>
        ) : null}
      </div>

      {!classId ? (
        <EmptyState title="Escolha uma classe">
          A investigação compara a carteira do administrador de uma data com a anterior.
        </EmptyState>
      ) : null}
      {remote?.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}

      {data ? (
        <div className="flex flex-col gap-8">
          <p className="text-body-md text-ink-secondary">{classLabel(data.fundo, data.classe)}</p>

          {data.anterior ? null : (
            <PartialDataBanner>
              Esta é a primeira carteira da classe: não há com o que comparar.
            </PartialDataBanner>
          )}
          {data.dias_uteis_entre !== null && data.dias_uteis_entre > 1 ? (
            <PartialDataBanner>
              Há <span className="tnum">{data.dias_uteis_entre}</span> dias úteis entre as duas
              carteiras: a comparação junta o movimento de vários dias.
            </PartialDataBanner>
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.anterior ? <SideCard title="Carteira anterior" side={data.anterior} /> : null}
            <SideCard title="Carteira atual" side={data.atual} />
          </div>

          {data.sugestoes.length > 0 ? (
            <section
              aria-label="Sugestões"
              className="flex flex-col gap-3 rounded-lg border border-gold bg-gold-subdued p-4"
            >
              <h3 className="text-heading-md text-ink-heading">Sugestões</h3>
              <p className="text-body-md text-gold-ink">
                Sugestão não é lançamento: a diferença entre duas carteiras nunca vira operação.
                Quem lança é uma pessoa, com a nota.
              </p>
              <ul className="flex flex-col gap-2 text-body-md text-ink">
                {data.sugestoes.map((item, index) => (
                  <li key={`${item.tipo}|${item.chave ?? ''}|${index}`}>{item.texto}</li>
                ))}
              </ul>
              <Link
                href="/operacao/backoffice/lancamentos"
                className="text-body-md text-primary underline-offset-2 hover:underline"
              >
                Abrir Lançamentos
              </Link>
            </section>
          ) : null}

          {data.ponte ? <Bridge data={data.ponte} metric={metric} /> : null}
          {data.anterior ? <Lines lines={data.linhas} /> : null}
          {data.anterior ? <Provisions provisions={data.provisoes} /> : null}
        </div>
      ) : null}
    </div>
  );
}
