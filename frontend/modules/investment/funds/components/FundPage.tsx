'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { FundCompliancePanel } from '@/modules/investment/compliance';
import { FundLiquidityPanel } from '@/modules/investment/liquidity';
import { FundPerformancePanel } from '@/modules/investment/performance';
import { FundRiskPanel } from '@/modules/investment/risk';
import { FundStatementsPanel } from '@/modules/investment/statements';
import { AgendaWorkspace, SubjectHistory } from '@/modules/task/agenda';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import { entityHref, findEntity, tabsForEntity } from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams, todayIso } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCnpj,
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
} from '@/shared/utils/format';

import { getFund } from '../services/funds.service';
import {
  chosenClassId,
  defaultFundSubTab,
  FUND_SUB_TAB_LABELS,
  fundSubTabs,
  isFundSubTab,
  isFundTab,
  pageClasses,
  type FundTab,
} from '../utils/fundView';

import { FundComposition, FundMaturities } from './FundAnalysisPanels';
import { FundReportButton } from './FundReportButton';
import { FundPanorama, FundPortfolio } from './FundTabs';

const loadFund = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getFund(id, new URLSearchParams(query));
};

export interface FundPageProps {
  id: string;
  tab: FundTab;
  /** A sub-aba (`risco/liquidez`); sem ela, a padrão da aba. */
  subTab?: string;
  /** Definir a política de caixa do fundo (`gerir_liquidez`). */
  canWriteLiquidity?: boolean;
  /** Pedir exceção a um rompimento (`gerir_enquadramento`). */
  canWriteCompliance?: boolean;
  /** Avaliar o risco do fundo e gerir os cenários de stress (`gerir_risco`). */
  canWriteRisk?: boolean;
  /** Lançar e anular aporte e resgate do fundo (`gerir_passivo`). */
  canWriteCapital?: boolean;
  /** Lançar e anular evento de cota, rendimento e amortização (`lancar_evento`). */
  canLaunchEvent?: boolean;
  /** Anular movimentação realizada (`reconciliar`). */
  canAnnulMovement?: boolean;
  /** Dar a identificação ao código de provisão do fundo (editar_cadastro). */
  canEditProvisionAlias?: boolean;
  /** Informar e anular o preço médio de uma posição (`informar_preco_medio`). */
  canEditCostAnchors?: boolean;
  /** Cadastrar e encerrar o benchmark das subclasses do fundo (editar_cadastro). */
  canEditBenchmark?: boolean;
  /** Gerir os modelos e as apurações das demonstrações da subclasse (gerir_demonstracoes). */
  canManageStatements?: boolean;
  /** Criar e encerrar evento da agenda do fundo, finalizar e anexar evidência (`gerir_agenda`). */
  canManageAgenda?: boolean;
  /** Corrigir o valor das taxas de um mês do histórico da Previsão de Taxas (editar_cadastro). */
}

/**
 * A página do fundo (arquitetura de páginas › Página de entidade): caminho, cabeçalho,
 * números-chave e as abas que já têm conteúdo (Panorama, Carteira, Análise, Resultados, Risco,
 * Governança). As outras entram quando houver o que mostrar. A ficha do fundo mora no Panorama.
 */
export function FundPage({
  id,
  tab,
  subTab,
  canWriteLiquidity = false,
  canWriteCompliance = false,
  canWriteRisk = false,
  canWriteCapital = false,
  canLaunchEvent = false,
  canAnnulMovement = false,
  canEditProvisionAlias = false,
  canEditCostAnchors = false,
  canEditBenchmark = false,
  canManageStatements = false,
  canManageAgenda = false,
}: FundPageProps) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const context = parseUrlContext(params);
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();
  const remote = useRemote(`${id}?${contextQuery}`, loadFund);

  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const fund = remote.data;

  // A página é de uma subclasse por vez (pacote pagina-fundo, regra 1): a da barra, que abre na
  // subclasse que carrega a carteira. Trocar de subclasse troca todas as abas.
  const classId = chosenClassId(fund.classes, fund.classe_da_carteira, params.get('classe'));
  const chosen = fund.classes.find((c) => c.id === classId) ?? null;
  const bar = pageClasses(fund.classes, fund.classe_da_carteira);
  const pickClass = (next: string) => {
    const query = new URLSearchParams(params.toString());
    query.set('classe', next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };
  // A subclasse escolhida viaja nos links das abas.
  const classQuery =
    chosen && params.get('classe') === chosen.id ? `classe=${encodeURIComponent(chosen.id)}` : '';

  const definition = findEntity('fundo');
  const fullQuery = [contextQuery, classQuery].filter(Boolean).join('&');
  const suffix = fullQuery ? `?${fullQuery}` : '';
  const tabs = (definition ? tabsForEntity(definition) : [])
    .filter((item) => isFundTab(item.id))
    .map((item) => ({
      id: item.id,
      label: item.label,
      href: `${entityHref({ entityType: 'fundo', id: fund.id, tab: item.id })}${suffix}`,
    }));
  const active = definition ? tabsForEntity(definition).find((item) => item.id === tab) : null;
  const subTabIds = fundSubTabs(tab);
  const activeSub = subTab && isFundSubTab(tab, subTab) ? subTab : defaultFundSubTab(tab);

  const subTabsNode =
    subTabIds.length > 0 ? (
      <SubTabs
        label={`Sub-abas de ${active?.label ?? ''}`}
        activeId={activeSub ?? ''}
        items={subTabIds.map((subId) => ({
          id: subId,
          label: FUND_SUB_TAB_LABELS[subId] ?? subId,
          href: `${entityHref({ entityType: 'fundo', id: fund.id, tab })}/${subId}${suffix}`,
        }))}
      />
    ) : null;
  // Risco › Indicadores e Liquidez levam o botão de avaliar na mesma linha das sub-abas.
  const subTabsInPanel =
    tab === 'risco' && (activeSub === 'indicadores' || activeSub === 'liquidez');

  const position = chosen?.ultima_carteira ?? null;
  const multi = bar.length > 1;
  const figures: Figure[] = [
    {
      label: multi ? 'PL da subclasse' : 'PL',
      value: position ? formatCurrency(position.pl) : '—',
    },
    {
      label: 'Cota patrimonial',
      value: position ? `R$ ${formatNumber(position.cota, 8)}` : '—',
    },
    {
      label: 'Número de cotas',
      value: position ? formatNumber(position.cotas, 6) : '—',
    },
    {
      label: 'Última carteira',
      value: position ? formatDate(position.data) : '—',
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <EntityHeader
        path={[
          { label: 'Gestão', href: '/operacao' },
          { label: 'Fundos', href: `/operacao/fundos${suffix}` },
          { label: fund.nome },
        ]}
        name={fund.nome}
        secondaryActions={
          <>
            <ContextDateControl />
            <FundReportButton
              fundId={fund.id}
              fundName={fund.nome}
              classId={chosen?.id ?? null}
              className={chosen?.nome ?? null}
              contextQuery={contextQuery}
              referenceDate={context.referenceDate}
            />
          </>
        }
        seals={
          <>
            <Pill>Fundo</Pill>
            <span className="tnum text-caption text-ink-mute">{formatCnpj(fund.cnpj)}</span>
            {fund.gestora ? <Pill>{fund.gestora}</Pill> : null}
          </>
        }
      />
      {multi ? (
        <FilterChips<string>
          label="Subclasse"
          value={chosen?.id ?? ''}
          onChange={pickClass}
          options={bar.map((c) => ({
            id: c.id,
            label: c.ultima_carteira
              ? `${c.nome} · ${formatMillions(c.ultima_carteira.pl)}`
              : c.nome,
            count: null,
          }))}
        />
      ) : null}
      <FiguresBand figures={figures} />
      <Tabs items={tabs} activeId={tab} label={`Abas de ${fund.nome}`} />
      {subTabsNode && !subTabsInPanel ? subTabsNode : null}
      {tab === 'panorama' ? (
        <FundPanorama fund={fund} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'carteira' ? (
        <FundPortfolio
          fund={fund}
          classId={classId}
          query={contextQuery}
          sub={activeSub ?? 'posicao'}
          canWriteCapital={canWriteCapital}
          canLaunchEvent={canLaunchEvent}
          canAnnulMovement={canAnnulMovement}
          canEditAlias={canEditProvisionAlias}
          canEditCostAnchors={canEditCostAnchors}
        />
      ) : null}
      {tab === 'risco' && activeSub === 'indicadores' ? (
        <FundRiskPanel
          fundId={fund.id}
          asOf={context.referenceDate}
          canWrite={canWriteRisk}
          subTabs={subTabsNode}
        />
      ) : null}
      {tab === 'risco' && activeSub === 'liquidez' ? (
        <FundLiquidityPanel
          fundId={fund.id}
          asOf={context.referenceDate}
          canWrite={canWriteLiquidity}
          subTabs={subTabsNode}
        />
      ) : null}
      {tab === 'risco' && activeSub === 'enquadramento' ? (
        <FundCompliancePanel
          fundId={fund.id}
          asOf={context.referenceDate}
          canWrite={canWriteCompliance}
        />
      ) : null}
      {tab === 'analise' && activeSub === 'composicao' ? (
        <FundComposition fundId={fund.id} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'analise' && activeSub === 'vencimentos' ? (
        <FundMaturities fundId={fund.id} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'resultados' && activeSub === 'performance' ? (
        <FundPerformancePanel
          fundId={fund.id}
          asOf={context.referenceDate}
          canEdit={canEditBenchmark}
        />
      ) : null}
      {tab === 'governanca' && activeSub === 'agenda' ? (
        <AgendaWorkspace
          today={todayIso()}
          canManage={canManageAgenda}
          subject={{ kind: 'fundo', id: fund.id }}
        />
      ) : null}
      {tab === 'governanca' && activeSub === 'historico' ? (
        <SubjectHistory subject={{ kind: 'fundo', id: fund.id }} canManage={canManageAgenda} />
      ) : null}
      {tab === 'resultados' && activeSub === 'demonstracoes' ? (
        <FundStatementsPanel
          classId={classId}
          className={chosen?.nome ?? fund.nome}
          canWrite={canManageStatements}
        />
      ) : null}
    </div>
  );
}
