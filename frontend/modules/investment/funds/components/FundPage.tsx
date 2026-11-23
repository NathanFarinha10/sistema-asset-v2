'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { FundCompliancePanel } from '@/modules/investment/compliance';
import { FundLiquidityPanel } from '@/modules/investment/liquidity';
import { FundPerformancePanel } from '@/modules/investment/performance';
import { FundRiskPanel } from '@/modules/investment/risk';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import { entityHref, findEntity, tabsForEntity } from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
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
  fundStatus,
  fundSubTabs,
  GAP_LABELS,
  isFundSubTab,
  isFundTab,
  isLate,
  pageClasses,
  positionStatus,
  type FundTab,
} from '../utils/fundView';

import { FundComposition, FundMaturities } from './FundAnalysisPanels';
import { FundPanorama, FundPortfolio, FundRegistryTab } from './FundTabs';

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
}

/**
 * A página do fundo (arquitetura de páginas › Página de entidade): caminho, cabeçalho,
 * números-chave e as abas que já têm conteúdo (Panorama, Carteira, Resultados, Risco,
 * Cadastro). As outras entram quando houver o que mostrar.
 */
export function FundPage({
  id,
  tab,
  subTab,
  canWriteLiquidity = false,
  canWriteCompliance = false,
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

  // A página é de uma classe por vez (pacote pagina-fundo, regra 1): a da barra, que abre na
  // classe que carrega a carteira. Trocar de classe troca todas as abas.
  const classId = chosenClassId(fund.classes, fund.classe_da_carteira, params.get('classe'));
  const chosen = fund.classes.find((c) => c.id === classId) ?? null;
  const bar = pageClasses(fund.classes, fund.classe_da_carteira);
  const pickClass = (next: string) => {
    const query = new URLSearchParams(params.toString());
    query.set('classe', next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  };
  // A classe escolhida viaja nos links das abas.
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

  const position = chosen?.ultima_carteira ?? null;
  const multi = bar.length > 1;
  const fundTotalContext =
    fund.pl === null
      ? fund.pl_ausente
        ? `Fundo: ${GAP_LABELS[fund.pl_ausente].toLowerCase()}`
        : undefined
      : `Fundo: ${formatMillions(fund.pl)} em ${formatDate(fund.data_pl)}`;

  const figures: Figure[] = [
    {
      label: multi ? 'PL da classe' : 'PL',
      value: position ? formatMillions(position.pl) : '—',
      status: position ? positionStatus(position) : fundStatus(fund),
      context: multi
        ? fundTotalContext
        : position
          ? `${formatCurrency(position.pl)} em ${formatDate(position.data)}`
          : 'Sem carteira até a data',
    },
    {
      label: 'Cota patrimonial',
      value: position ? formatNumber(position.cota, 8) : '—',
      status: position ? positionStatus(position) : undefined,
      context: position ? `${formatNumber(position.cotas, 6)} cotas` : undefined,
    },
    {
      label: 'Última carteira',
      value: position ? formatDate(position.data) : '—',
      context:
        position && chosen ? (
          <span className={isLate(chosen.dias_desde) ? 'text-overdue' : undefined}>
            {chosen.dias_desde === 0 ? 'do dia' : `${formatNumber(chosen.dias_desde)} dias atrás`}
          </span>
        ) : undefined,
    },
    {
      label: 'Última do administrador',
      value: chosen?.ultima_oficial ? formatDate(chosen.ultima_oficial.data) : '—',
      context: chosen?.ultima_oficial ? 'XML ANBIMA' : 'Nenhum XML até a data',
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <EntityHeader
        path={[
          { label: 'Operação', href: '/operacao' },
          { label: 'Fundos', href: `/operacao/fundos${suffix}` },
          { label: fund.nome },
        ]}
        name={fund.nome}
        seals={
          <>
            <Pill>Fundo</Pill>
            <span className="tnum text-caption text-ink-mute">{formatCnpj(fund.cnpj)}</span>
            {fund.gestora ? <Pill>{fund.gestora}</Pill> : null}
          </>
        }
      />
      <ContextDateControl />
      {multi ? (
        <FilterChips<string>
          label="Classe"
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
      {subTabIds.length > 0 ? (
        <SubTabs
          label={`Sub-abas de ${active?.label ?? ''}`}
          activeId={activeSub ?? ''}
          items={subTabIds.map((subId) => ({
            id: subId,
            label: FUND_SUB_TAB_LABELS[subId] ?? subId,
            href: `${entityHref({ entityType: 'fundo', id: fund.id, tab })}/${subId}${suffix}`,
          }))}
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <h2 className="text-heading-lg text-ink-heading">
          {active?.label}
          {activeSub ? ` › ${FUND_SUB_TAB_LABELS[activeSub] ?? activeSub}` : ''}
        </h2>
        {active?.question ? <p className="text-body-lg text-ink-mute">{active.question}</p> : null}
      </div>
      {tab === 'panorama' ? (
        <FundPanorama fund={fund} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'carteira' ? (
        <FundPortfolio fund={fund} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'cadastro' ? <FundRegistryTab fundId={fund.id} query={contextQuery} /> : null}
      {tab === 'risco' && activeSub === 'indicadores' ? <FundRiskPanel fundId={fund.id} /> : null}
      {tab === 'risco' && activeSub === 'liquidez' ? (
        <FundLiquidityPanel fundId={fund.id} canWrite={canWriteLiquidity} />
      ) : null}
      {tab === 'risco' && activeSub === 'enquadramento' ? (
        <FundCompliancePanel fundId={fund.id} canWrite={canWriteCompliance} />
      ) : null}
      {tab === 'analise' && activeSub === 'composicao' ? (
        <FundComposition fundId={fund.id} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'analise' && activeSub === 'vencimentos' ? (
        <FundMaturities fundId={fund.id} classId={classId} query={contextQuery} />
      ) : null}
      {tab === 'resultados' && activeSub === 'performance' ? (
        <FundPerformancePanel fundId={fund.id} asOf={context.referenceDate} />
      ) : null}
    </div>
  );
}
