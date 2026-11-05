'use client';

import { useSearchParams } from 'next/navigation';

import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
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
import { fundStatus, GAP_LABELS, isFundTab, isLate, type FundTab } from '../utils/fundView';

import { FundPanorama, FundPortfolio, FundRegistryTab } from './FundTabs';

const loadFund = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getFund(id, new URLSearchParams(query));
};

/**
 * A página do fundo (arquitetura de páginas › Página de entidade): caminho, cabeçalho,
 * números-chave e as abas que já têm conteúdo (Panorama, Carteira, Cadastro). As outras
 * entram quando houver o que mostrar.
 */
export function FundPage({ id, tab }: { id: string; tab: FundTab }) {
  const params = useSearchParams();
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

  const definition = findEntity('fundo');
  const suffix = contextQuery ? `?${contextQuery}` : '';
  const tabs = (definition ? tabsForEntity(definition) : [])
    .filter((item) => isFundTab(item.id))
    .map((item) => ({
      id: item.id,
      label: item.label,
      href: `${entityHref({ entityType: 'fundo', id: fund.id, tab: item.id })}${suffix}`,
    }));
  const active = definition ? tabsForEntity(definition).find((item) => item.id === tab) : null;

  const live = fund.classes.filter((c) => !c.encerrada);
  const single = live.length === 1 ? live[0] : null;
  const latest = live
    .map((c) => c.ultima_carteira?.data)
    .filter((d): d is string => !!d)
    .sort()[0];
  const behind = Math.max(...live.map((c) => c.dias_desde ?? 0), 0);
  const official = live
    .map((c) => c.ultima_oficial?.data)
    .filter((d): d is string => !!d)
    .sort()
    .reverse()[0];
  const status = fundStatus(fund);

  const figures: Figure[] = [
    {
      label: 'PL',
      value: fund.pl === null ? '—' : formatMillions(fund.pl),
      status,
      context:
        fund.pl === null
          ? fund.pl_ausente
            ? GAP_LABELS[fund.pl_ausente]
            : undefined
          : `${formatCurrency(fund.pl)} em ${formatDate(fund.data_pl)}`,
    },
    single?.ultima_carteira
      ? {
          label: 'Cota',
          value: formatNumber(single.ultima_carteira.cota, 8),
          status,
          context: `${formatNumber(single.ultima_carteira.cotas, 6)} cotas`,
        }
      : { label: 'Classes', value: formatNumber(live.length), context: 'vivas no cadastro' },
    {
      label: 'Última carteira',
      value: latest ? formatDate(latest) : '—',
      context: latest ? (
        <span className={isLate(behind) ? 'text-overdue' : undefined}>
          {behind === 0 ? 'do dia' : `${formatNumber(behind)} dias atrás`}
        </span>
      ) : undefined,
    },
    {
      label: 'Última do administrador',
      value: official ? formatDate(official) : '—',
      context: official ? 'XML ANBIMA' : 'Nenhum XML até a data',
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
      <FiguresBand figures={figures} />
      <Tabs items={tabs} activeId={tab} label={`Abas de ${fund.nome}`} />
      <div className="flex flex-col gap-2">
        <h2 className="text-heading-lg text-ink-heading">{active?.label}</h2>
        {active?.question ? <p className="text-body-lg text-ink-mute">{active.question}</p> : null}
      </div>
      {tab === 'panorama' ? <FundPanorama fund={fund} /> : null}
      {tab === 'carteira' ? <FundPortfolio fund={fund} /> : null}
      {tab === 'cadastro' ? <FundRegistryTab fundId={fund.id} query={contextQuery} /> : null}
    </div>
  );
}
