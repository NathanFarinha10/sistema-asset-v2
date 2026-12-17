'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ComponentType } from 'react';

import { Card } from '@/shared/components/ui/Card';
import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { FactList } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import { entityHref, findEntity, tabsForEntity } from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCnpj,
  formatCurrency,
  formatDate,
  formatNumber,
  formatMillions,
} from '@/shared/utils/format';

import { AgendaWorkspace, SubjectHistory } from '@/modules/task/agenda';
import { todayIso } from '@/shared/lib/urlContext';

import { getHouse, getManagerRegistry } from '../services/funds.service';
import {
  defaultManagerSubTab,
  isManagerSubTab,
  isManagerTab,
  MANAGER_CATEGORY_LABELS,
  MANAGER_ISSUE_LABELS,
  MANAGER_STATUS_LABELS,
  MANAGER_SUB_TAB_LABELS,
  MANAGER_TAB_LABELS,
  managerShare,
  managerSubTabs,
  tabsOfManager,
  UNKNOWN_MANAGER,
  type ManagerTab,
} from '../utils/managerView';

import { AumEvolutionSection } from './AumEvolutionCard';
import { comparisonFigure, CompositionGrid, concentrationFigures, FundsCard } from './HousePanels';

const loadHouse = (key: string) => {
  const [id, query = ''] = key.split('?');
  const params = new URLSearchParams(query);
  params.set('gestora', id);
  return getHouse(params);
};

const loadRegistry = (cnpj: string) => getManagerRegistry(cnpj);

export interface ManagerPageProps {
  /** A chave da gestora: o CNPJ (14 dígitos) ou "nao_informada". */
  id: string;
  tab: ManagerTab;
  /** A sub-aba (`governanca/historico`); sem ela, a padrão da aba. */
  subTab?: string;
  /** Criar evento, finalizar e guardar documento na Governança (`gerir_agenda`). */
  canManageAgenda?: boolean;
  /**
   * A exposição por classe de ativo dos fundos dela, que é de outro módulo: a casca passa o
   * componente (`AssetClassExposureCard`) e a página diz de quais fundos.
   */
  ExposureCard?: ComponentType<{ fundIds?: string[] }>;
  /** A mesma exposição ao longo do tempo (AssetClassEvolutionCard), também montada pela casca. */
  ExposureEvolution?: ComponentType<{ fundIds?: string[] }>;
}

/** A aba Cadastro: a ficha resumida da gestora; a completa e a edição ficam em Cadastro › Gestoras. */
function ManagerRegistryTab({ cnpj }: { cnpj: string }) {
  const remote = useRemote(cnpj, loadRegistry);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const manager = remote.data;
  if (!manager) {
    return (
      <EmptyState title="Gestora ainda fora do Cadastro">
        Os fundos citam este CNPJ, mas a gestora não foi cadastrada em Cadastro › Gestoras.
      </EmptyState>
    );
  }
  return (
    <Card title="Ficha da gestora">
      <div className="flex flex-col gap-4">
        <FactList
          items={[
            ['Razão social', manager.razao_social],
            ['Situação', MANAGER_STATUS_LABELS[manager.situacao] ?? manager.situacao],
            [
              'Categoria na CVM',
              manager.categoria_cvm
                ? (MANAGER_CATEGORY_LABELS[manager.categoria_cvm] ?? manager.categoria_cvm)
                : null,
            ],
            ['Código CVM', manager.codigo_cvm],
            ['Código ANBIMA', manager.codigo_anbima],
            ['Diretor de gestão', manager.diretor_gestao],
            [
              'Fundos no Cadastro',
              <span key="f" className="tnum">
                {formatNumber(manager.fundos)} ({formatNumber(manager.classes_ativas)} subclasses
                ativas)
              </span>,
            ],
            [
              'Pendências',
              manager.pendencias.length > 0
                ? manager.pendencias.map((p) => MANAGER_ISSUE_LABELS[p] ?? p).join(', ')
                : 'Nenhuma',
            ],
          ]}
        />
        <p className="text-body-md text-ink-secondary">
          Responsáveis, documentos e histórico estão na{' '}
          <Link
            href={`/cadastro/gestoras?gestora=${manager.id}`}
            className="text-primary underline-offset-2 hover:underline"
          >
            ficha da gestora no Cadastro
          </Link>
          .
        </p>
      </div>
    </Card>
  );
}

/**
 * A Governança da gestora: a agenda dos eventos dela e o histórico dos documentos. A agenda guarda
 * a gestora pelo id da unidade da organização, que vem do Cadastro pelo CNPJ.
 */
function ManagerGovernance({
  cnpj,
  sub,
  canManage,
}: {
  cnpj: string;
  sub: string | undefined;
  canManage: boolean;
}) {
  const remote = useRemote(cnpj, loadRegistry);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={4} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!remote.data) {
    return (
      <EmptyState title="Gestora ainda fora do Cadastro">
        A agenda e o histórico dependem da gestora estar cadastrada em Cadastro › Gestoras.
      </EmptyState>
    );
  }
  const subject = { kind: 'gestora', id: remote.data.id } as const;
  return sub === 'historico' ? (
    <SubjectHistory subject={subject} canManage={canManage} />
  ) : (
    <AgendaWorkspace today={todayIso()} canManage={canManage} subject={subject} />
  );
}

/**
 * A página da gestora (arquitetura de páginas › Página de entidade): o AUM dela na data, a fatia
 * no AUM Total da casa, o crescimento no ano e em 12 meses, a concentração em poucos fundos, a
 * evolução do AUM e da exposição por classe de ativo, a composição do AUM (tipo de fundo,
 * administrador e classe de ativo), os fundos que ela gere e os documentos do Cadastro. O movimento
 * do dia (variações de cota, captação) fica no Dashboard. Os números vêm do mesmo motor dos Big Numbers da casa, filtrados pela
 * gestora; a tela só mostra. As abas sem conteúdo ainda não aparecem.
 */
export function ManagerPage({
  id,
  tab,
  subTab,
  canManageAgenda = false,
  ExposureCard,
  ExposureEvolution,
}: ManagerPageProps) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();
  const remote = useRemote(`${id}?${contextQuery}`, loadHouse);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  const h = remote.data;
  const mine = h?.gestoras.find((g) => g.chave === id) ?? null;
  const suffix = contextQuery ? `?${contextQuery}` : '';
  if (!h || !mine) {
    return (
      <EmptyState title="Gestora sem carteira nesta data">
        Esta gestora não tem fundo com carteira até a data escolhida.{' '}
        <Link
          href={`/operacao/gestoras${suffix}`}
          className="text-primary underline-offset-2 hover:underline"
        >
          Voltar às gestoras
        </Link>
      </EmptyState>
    );
  }

  const share = managerShare(h.gestoras, id);
  const available = tabsOfManager(id);
  const definition = findEntity('gestora');
  const tabs = (definition ? tabsForEntity(definition) : [])
    .filter((item) => isManagerTab(item.id) && available.includes(item.id))
    .map((item) => ({
      id: item.id,
      label: MANAGER_TAB_LABELS[item.id as ManagerTab] ?? item.label,
      href: `${entityHref({ entityType: 'gestora', id, tab: item.id })}${suffix}`,
    }));
  const subTabIds = managerSubTabs(tab);
  const activeSub = subTab && isManagerSubTab(tab, subTab) ? subTab : defaultManagerSubTab(tab);

  return (
    <div className="flex flex-col gap-6">
      <EntityHeader
        path={[
          { label: 'Gestão', href: '/operacao' },
          { label: 'Gestoras', href: `/operacao/gestoras${suffix}` },
          { label: mine.nome },
        ]}
        name={mine.nome}
        secondaryActions={<ContextDateControl />}
        seals={
          <>
            <Pill>Gestora</Pill>
            {id !== UNKNOWN_MANAGER ? (
              <span className="tnum text-caption text-ink-mute">{formatCnpj(id)}</span>
            ) : null}
          </>
        }
      />
      <FiguresBand
        figures={[
          {
            label: 'AUM',
            value: formatMillions(h.aum_bruto),
            context:
              share === null
                ? formatCurrency(h.aum_bruto)
                : `${formatCurrency(h.aum_bruto)} · ${formatNumber(share, 1)}% do AUM Total`,
          },
          {
            label: 'Fundos',
            value: formatNumber(h.fundos),
            context: `${formatNumber(h.classes)} subclasses`,
          },
          {
            label: 'Última carteira',
            value: h.janela.ate ? formatDate(h.janela.ate) : '—',
          },
        ]}
      />
      <Tabs items={tabs} activeId={tab} label={`Abas de ${mine.nome}`} />
      {subTabIds.length > 0 ? (
        <SubTabs
          label={`Sub-abas de ${tabs.find((item) => item.id === tab)?.label ?? ''}`}
          activeId={activeSub ?? ''}
          items={subTabIds.map((subId) => ({
            id: subId,
            label: MANAGER_SUB_TAB_LABELS[subId] ?? subId,
            href: `${entityHref({ entityType: 'gestora', id, tab })}/${subId}${suffix}`,
          }))}
        />
      ) : null}

      {tab === 'panorama' ? (
        <div className="flex flex-col gap-6">
          <FiguresBand
            figures={[
              comparisonFigure('Year to Date', h.comparacao.fim_do_ano),
              comparisonFigure('Em 12 meses', h.comparacao.meses_12),
              ...concentrationFigures(h),
            ]}
          />
          <AumEvolutionSection manager={id} />
          {ExposureEvolution ? (
            <ExposureEvolution fundIds={h.fundos_no_aum.map((f) => f.fundo_id)} />
          ) : null}
          <CompositionGrid h={h}>
            {ExposureCard ? (
              <ExposureCard fundIds={h.fundos_no_aum.map((f) => f.fundo_id)} />
            ) : null}
          </CompositionGrid>
        </div>
      ) : null}
      {tab === 'carteira' ? (
        <FundsCard h={h} showManager={false} link title="Fundos geridos" />
      ) : null}
      {tab === 'governanca' && id !== UNKNOWN_MANAGER ? (
        <ManagerGovernance cnpj={id} sub={activeSub} canManage={canManageAgenda} />
      ) : null}
      {tab === 'cadastro' && id !== UNKNOWN_MANAGER ? <ManagerRegistryTab cnpj={id} /> : null}
    </div>
  );
}
