'use client';

import Link from 'next/link';
import { useState } from 'react';

import { AssetClassEvolutionCard } from '@/modules/investment/assets';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate, formatNumber } from '@/shared/utils/format';

import type { FundDetail } from '../schemas/funds.schemas';
import { getFundRegistry } from '../services/funds.service';
import { CLASS_KIND_LABELS } from '../utils/fundView';
import { monthOf } from '../utils/portfolioTools';

import { CapitalFlowsPanel } from '@/modules/investment/capital-flows';
import { FundEventsPanel } from '@/modules/investment/events';
import { FundMovementsPanel } from '@/modules/investment/movements';
import { BoletaBoard } from '@/modules/investment/trading';

import { CostAnchorsPanel } from './CostAnchorsPanel';
import { DayPortfolioPanel } from './DayPortfolioPanel';
import { FundClassesCard, FundEvolutionCharts, FundSheet } from './FundPanoramaPanels';
import { ComparisonPanel, FeesPanel } from './FundPortfolioTools';
import { ProvisionsPanel } from './ProvisionsPanel';

/**
 * Panorama: a evolução do PL e da cota patrimonial, a última carteira de cada subclasse e a
 * ficha do fundo.
 */
export function FundPanorama({
  fund,
  classId,
  query,
}: {
  fund: FundDetail;
  classId: string | null;
  query: string;
}) {
  return (
    <div className="flex flex-col gap-6">
      <FundEvolutionCharts fundId={fund.id} classId={classId} query={query} />
      <AssetClassEvolutionCard fundIds={[fund.id]} />
      <FundClassesCard fund={fund} />
      <FundSheet fundId={fund.id} classId={classId} query={query} />
    </div>
  );
}

/**
 * Carteira: a posição do dia e as ferramentas da subclasse (preço médio, comparação, provisões, taxas e
 * movimentações). A data escolhida no calendário leva à carteira mais recente até ela, e todas as
 * sub-abas leem essa mesma carteira.
 */
export function FundPortfolio({
  fund,
  classId,
  query,
  sub,
  canWriteCapital = false,
  canLaunchEvent = false,
  canAnnulMovement = false,
  canEditAlias = false,
  canEditCostAnchors = false,
}: {
  fund: FundDetail;
  classId: string | null;
  query: string;
  sub: string;
  /** Lançar e anular captação do fundo (`gerir_passivo`). */
  canWriteCapital?: boolean;
  /** Lançar e anular evento de cota, rendimento e amortização (`lancar_evento`). */
  canLaunchEvent?: boolean;
  /** Anular movimentação realizada (`reconciliar`). */
  canAnnulMovement?: boolean;
  /** Dar a identificação ao código de provisão (editar_cadastro). */
  canEditAlias?: boolean;
  /** Informar e anular o preço médio de uma posição (`informar_preco_medio`). */
  canEditCostAnchors?: boolean;
}) {
  // A subclasse é a da página (barra de subclasses); a encerrada não entra na barra.
  const chosen = fund.classes.find((c) => c.id === classId) ?? null;
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  if (!chosen) {
    return <EmptyState title="Sem subclasses">O fundo não tem subclasse no cadastro.</EmptyState>;
  }

  // O histórico vem da mais nova para a mais antiga.
  const history = chosen.historico;
  const selected =
    (pickedDate ? history.find((p) => p.data <= pickedDate) : null) ?? history[0] ?? null;
  const newest = history[0]?.data;
  const oldest = history[history.length - 1]?.data;

  // A captação não depende de haver carteira: o fundo sem carteira ainda recebe lançamento.
  if (!selected && sub === 'movimentacoes') {
    return (
      <div className="flex flex-col gap-6">
        <CapitalFlowsPanel fundId={fund.id} classId={chosen.id} canManage={canWriteCapital} />
        <MovementsSections
          fundId={fund.id}
          classId={chosen.id}
          canLaunchEvent={canLaunchEvent}
          canAnnulMovement={canAnnulMovement}
        />
      </div>
    );
  }

  if (!selected) {
    return (
      <EmptyState title="Sem carteira até a data">
        Consulte o{' '}
        <Link
          href="/operacao/backoffice/ingestao"
          className="text-primary underline-offset-2 hover:underline"
        >
          histórico de arquivos
        </Link>{' '}
        para acompanhar os XMLs recebidos.
      </EmptyState>
    );
  }

  const dateControl = (
    <input
      type="date"
      aria-label="Data da carteira"
      value={selected.data}
      min={oldest}
      max={newest}
      onChange={(event) => setPickedDate(event.target.value || null)}
      className="tnum h-8 rounded-full border border-hairline-input bg-canvas px-3 text-button-sm text-ink focus:border-primary focus:outline-none"
    />
  );

  return (
    <div className="flex flex-col gap-6">
      {sub === 'comparacao' ? (
        <ComparisonPanel
          fundId={fund.id}
          fundName={fund.nome}
          className={chosen.nome}
          positionId={selected.carteira_id}
          dateControl={dateControl}
        />
      ) : sub === 'preco-medio' ? (
        <CostAnchorsPanel
          fundId={fund.id}
          positionId={selected.carteira_id}
          dateControl={dateControl}
          canEdit={canEditCostAnchors}
        />
      ) : sub === 'provisoes' ? (
        <ProvisionsPanel
          fundId={fund.id}
          positionId={selected.carteira_id}
          dateControl={dateControl}
          canEditAlias={canEditAlias}
        />
      ) : sub === 'taxas' ? (
        <FeesPanel
          fundId={fund.id}
          classId={chosen.id}
          month={monthOf(selected.data)}
          dateControl={dateControl}
        />
      ) : sub === 'movimentacoes' ? (
        <div className="flex flex-col gap-6">
          <CapitalFlowsPanel fundId={fund.id} classId={chosen.id} canManage={canWriteCapital} />
          <MovementsSections
            fundId={fund.id}
            classId={chosen.id}
            canLaunchEvent={canLaunchEvent}
            canAnnulMovement={canAnnulMovement}
          />
        </div>
      ) : (
        <DayPortfolioPanel
          dateControl={dateControl}
          fundId={fund.id}
          fundName={fund.nome}
          className={chosen.nome}
          positionId={selected.carteira_id}
          query={query}
          multiClassMemory={
            fund.classes.filter((c) => !c.encerrada).length > 1 && selected.fonte !== 'xml_anbima'
          }
        />
      )}
    </div>
  );
}
/**
 * O que o fundo movimentou além da captação: as movimentações realizadas (compras e vendas que o
 * analista confirmou ao subir a carteira), as boletas registradas (com a liquidação e a operação
 * da esteira de cada uma) e os rendimentos e amortizações pagos aos cotistas, que corrigem a cota
 * ajustada e o retorno da subclasse.
 */
function MovementsSections({
  fundId,
  classId,
  canLaunchEvent,
  canAnnulMovement,
}: {
  fundId: string;
  classId: string;
  canLaunchEvent: boolean;
  canAnnulMovement: boolean;
}) {
  return (
    <>
      <FundMovementsPanel fundId={fundId} classId={classId} canAnnul={canAnnulMovement} />
      <PanelSection title="Boletas do fundo">
        <BoletaBoard fundId={fundId} />
      </PanelSection>
      <FundEventsPanel classId={classId} canWrite={canLaunchEvent} />
    </>
  );
}

const loadRegistry = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getFundRegistry(id, new URLSearchParams(query));
};

/** Cadastro: resumo de leitura; a edição fica em Cadastro › Fundos e subclasses. */
export function FundRegistryTab({ fundId, query }: { fundId: string; query: string }) {
  const remote = useRemote(`${fundId}?${query}`, loadRegistry);
  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const fund = remote.data;
  const party = (p: { cnpj: string | null; nome: string | null } | null) =>
    p ? [p.nome, formatCnpj(p.cnpj)].filter(Boolean).join(' · ') : null;
  const fee = (value: number | null) => (value === null ? null : `${formatNumber(value, 4)}% a.a.`);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-heading-md text-ink-heading">Ficha</h3>
          <Link
            href={`/cadastro/fundos?fundo=${fund.id}`}
            className="inline-flex min-h-9 items-center rounded-full border border-hairline-input px-4 text-body-md text-ink hover:bg-canvas-soft"
          >
            Editar no Cadastro
          </Link>
        </div>
        <FactList
          items={[
            [
              'CNPJ',
              <span key="c" className="tnum">
                {formatCnpj(fund.cnpj)}
              </span>,
            ],
            ['Tipo ANBIMA', fund.tipo_anbima],
            ['Condomínio', fund.condominio],
            [
              'Listado',
              fund.listado === null ? null : fund.listado ? `Sim (${fund.ticker ?? '—'})` : 'Não',
            ],
            ['Gestora', party(fund.gestora)],
            ['Administrador', party(fund.administrador)],
            ['Custodiante', party(fund.custodiante)],
            ['Taxa de gestão', fee(fund.taxas.gestao)],
            ['Taxa de administração', fee(fund.taxas.administracao)],
            ['Taxa de custódia', fee(fund.taxas.custodia)],
          ]}
        />
      </section>
      <PanelSection title="Subclasses">
        <DataTable
          caption="Subclasses do cadastro"
          rows={fund.classes}
          getRowKey={(row) => row.id}
          density="dense"
          columns={[
            {
              key: 'nome',
              header: 'Subclasse',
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
              key: 'isin',
              header: 'ISIN',
              render: (row) => row.identificadores.find((i) => i.tipo === 'isin')?.valor ?? '—',
            },
            {
              key: 'vigencia',
              header: 'Vigência',
              numeric: true,
              render: (row) =>
                `${formatDate(row.vigente_desde)}${row.vigente_ate ? ` a ${formatDate(row.vigente_ate)}` : ''}`,
            },
          ]}
        />
      </PanelSection>
    </div>
  );
}
