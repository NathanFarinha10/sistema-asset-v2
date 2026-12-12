'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DataTable } from '@/shared/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { parseUrlContext, todayIso, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
  formatPercent,
} from '@/shared/utils/format';

import type { Scenario } from '../schemas/equity.schemas';
import { endBook, getBook } from '../services/equity.service';
import { formatMonthName, formatQuarter } from '../utils/bookView';
import { formatMonth, formatPoints, phaseLabel, scenarioOf } from '../utils/equityView';

import { BookEditor } from './BookEditor';
import { BookExposureChart } from './BookExposureChart';
import { BookProjectFlows } from './BookProjectFlows';
import { BookWorkProgress } from './BookWorkProgress';
import { BOOKS_HREF } from './EquityBooks';
import { useEquityQuery } from './EquityDashboard';

/** O cenário mostrado: com o financiamento à produção. */
const SCENARIO: Scenario = 'apos';

const loadBook = (key: string) => {
  const [head, text = ''] = key.split('?');
  return getBook(head.split('#')[0], new URLSearchParams(text));
};
/** Um indicador ao lado do gráfico: o número grande e o que ele é. A conta vem da API. */
function IndicatorCard({
  value,
  label,
  seal = true,
}: {
  value: string;
  label: string;
  seal?: boolean;
}) {
  return (
    <div className="flex min-w-[12rem] flex-1 flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4 shadow-level-1">
      <div className="flex items-start justify-between gap-2">
        <span className="tnum text-figure-xl text-gold-ink">{value}</span>
        {seal ? <StatusSeal status="estimated" /> : null}
      </div>
      <span className="micro-cap text-ink-secondary">{label}</span>
    </div>
  );
}

export function EquityBookPage({ id, canManage }: { id: string; canManage: boolean }) {
  const query = useEquityQuery();
  const params = useSearchParams();
  const router = useRouter();
  const referenceMonth = (parseUrlContext(params).referenceDate ?? todayIso()).slice(0, 7);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const remote = useRemote(`${id}#${version}?${query}`, loadBook);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const book = remote.data;
  const result = book.resultado;
  // O book se lê com o financiamento à produção, como a casa o contrata.
  const s = result ? scenarioOf(result.resumo, SCENARIO) : null;

  const end = async () => {
    if (!confirmEnd) {
      setConfirmEnd(true);
      return;
    }
    try {
      await endBook(id);
      router.push(withContext(BOOKS_HREF, parseUrlContext(params)));
    } catch (error) {
      setConfirmEnd(false);
      setEndError(error instanceof Error ? error.message : 'O book não foi encerrado.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            href={withContext(BOOKS_HREF, parseUrlContext(params))}
            className="text-body-md text-primary underline-offset-2 hover:underline"
          >
            ‹ Books
          </Link>
          <h2 className="text-heading-lg text-ink-heading">{book.nome}</h2>
          {book.observacoes ? (
            <p className="text-body-md text-ink-mute">{book.observacoes}</p>
          ) : null}
        </div>
        {canManage ? (
          <div className="flex items-center gap-2">
            <Button
              variant={confirmEnd ? 'destructive' : 'ghost'}
              size="sm"
              onClick={() => void end()}
            >
              {confirmEnd ? 'Confirmar: encerrar o book' : 'Encerrar'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setEditing(true)}>
              Editar
            </Button>
          </div>
        ) : null}
      </div>
      {endError ? (
        <p role="alert" className="text-body-md text-destructive">
          {endError}
        </p>
      ) : null}

      {!result || !s ? (
        <EmptyState title="Book sem empreendimentos">
          Acrescente empreendimentos e as fatias para ver o capital, o resultado e a obra do
          cenário.
        </EmptyState>
      ) : (
        <>
          <Card title="Caixa consolidado do book">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_15rem]">
              <BookExposureChart
                points={result.fluxo_mensal.map((p) => ({
                  mes: p.mes,
                  acumulado: p.acumulado_apos,
                }))}
                peakMonth={s.peakMonth}
                paybackMonth={s.breakeven}
                timelines={result.linha_do_tempo}
              />
              <div className="flex flex-row flex-wrap gap-3 xl:flex-col">
                <IndicatorCard
                  value={formatMillions(s.peak)}
                  label={`Exposição máxima dos projetos (${formatMonthName(s.peakMonth)})`}
                />
                <IndicatorCard
                  value={formatQuarter(s.breakeven)}
                  label="Payback: fluxo de caixa acumulado positivo"
                />
                <IndicatorCard value={formatPercent(s.irr, 1)} label="TIR do book" />
                <IndicatorCard value={formatMillions(s.result)} label="Resultado projetado" />
                <IndicatorCard
                  value={formatMillions(result.vgv_alocado)}
                  label="VGV alocado"
                  seal={false}
                />
              </div>
            </div>
          </Card>
          <Card title="Empreendimentos do book">
            <DataTable
              caption="Empreendimentos do book e o que cada um pesa"
              rows={result.itens}
              getRowKey={(row) => row.empreendimento_id}
              columns={[
                { key: 'nome', header: 'Empreendimento', render: (row) => row.nome },
                { key: 'fase', header: 'Fase', render: (row) => phaseLabel(row.fase) },
                {
                  key: 'fatia',
                  header: 'Fatia',
                  numeric: true,
                  render: (row) => formatPoints(row.fatia, 2),
                },
                {
                  key: 'vgv',
                  header: 'VGV alocado',
                  numeric: true,
                  render: (row) => formatCurrency(row.vgv_alocado),
                },
                {
                  key: 'capital',
                  header: 'Capital exigido',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatCurrency(row.cenarios[SCENARIO].capital_exigido) : '—',
                },
                {
                  key: 'resultado',
                  header: 'Resultado',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatCurrency(row.cenarios[SCENARIO].resultado) : '—',
                },
                {
                  key: 'tir',
                  header: 'TIR',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatPercent(row.cenarios[SCENARIO].tir, 1) : '—',
                },
                {
                  key: 'payback',
                  header: 'Payback',
                  numeric: true,
                  render: (row) =>
                    row.cenarios ? formatMonth(row.cenarios[SCENARIO].payback) : '—',
                },
              ]}
            />
          </Card>
          <Card title="Obra: previsto e realizado">
            <BookWorkProgress
              timelines={result.linha_do_tempo}
              referenceMonth={referenceMonth}
              bookPlanned={result.obra.pontos.map((p) => ({ mes: p.mes, pct: p.pct }))}
              fullCostProjects={result.obra.projetos_pelo_custo_cheio}
            />
          </Card>
          <Card title="Fluxo financeiro dos projetos">
            <BookProjectFlows
              items={result.itens.map((item) => ({
                id: item.empreendimento_id,
                name: item.nome,
                flow: item.fluxo_mensal.map((p) => ({ mes: p.mes, apos: p.apos })),
                result: item.cenarios?.apos.resultado ?? null,
                capital: item.cenarios?.apos.capital_exigido ?? null,
              }))}
              total={result.fluxo_mensal.map((p) => ({ mes: p.mes, apos: p.apos }))}
            />
          </Card>
        </>
      )}

      {book.historico.length > 1 ? (
        <Card title="Histórico do book">
          <DataTable
            caption="Versões do book"
            rows={book.historico}
            getRowKey={(row) => row.id}
            columns={[
              {
                key: 'desde',
                header: 'Vale desde',
                numeric: true,
                render: (row) => formatDate(row.vigente_desde),
              },
              { key: 'nome', header: 'Nome', render: (row) => row.nome },
              {
                key: 'qtd',
                header: 'Empreendimentos',
                numeric: true,
                render: (row) => formatNumber(row.empreendimentos),
              },
              { key: 'por', header: 'Registrado por', render: (row) => row.registrado_por },
            ]}
          />
        </Card>
      ) : null}

      {editing ? (
        <BookEditor
          book={book}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </div>
  );
}
