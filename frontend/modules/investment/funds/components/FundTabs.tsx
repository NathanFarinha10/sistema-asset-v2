'use client';

import Link from 'next/link';
import { useState } from 'react';

import { AssetClassEvolutionCard } from '@/modules/investment/assets';
import { PanelSection } from '@/shared/components/ui/FactList';
import { EmptyState } from '@/shared/components/ui/States';

import type { FundDetail } from '../schemas/funds.schemas';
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
