'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import {
  CATEGORY_LABELS,
  IDENTIFIER_KIND_LABELS,
  MOLD_LABELS,
  vocabularyLabel,
} from '@/shared/config/instruments';
import { entityHref, findEntity, tabsForEntity } from '@/shared/config/navigation';
import { parseUrlContext, todayIso, toSearchParams } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import {
  formatCnpj,
  formatCurrency,
  formatDate,
  formatMillions,
  formatNumber,
} from '@/shared/utils/format';

import type { AssetDetail, AssetHolder } from '../schemas/assets.schemas';
import { getAsset, getInstrumentRegistry } from '../services/assets.service';
import {
  ASSET_SUB_TAB_LABELS,
  ASSET_TAB_LABELS,
  assetSubTabs,
  defaultAssetSubTab,
  isAssetSubTab,
  isAssetTab,
  SOURCE_LABELS,
  type AssetTab,
} from '../utils/assetView';

import { AgendaWorkspace, SubjectHistory } from '@/modules/task/agenda';

import { AssetPanorama } from './AssetPanorama';

const splitKey = (key: string) => {
  const [id, query = ''] = key.split('?');
  return [id, new URLSearchParams(query)] as const;
};
const loadAsset = (key: string) => getAsset(...splitKey(key));
const loadRegistry = (key: string) => getInstrumentRegistry(...splitKey(key));

const fundCarteiraHref = (holder: AssetHolder) =>
  `${entityHref({ entityType: 'fundo', id: holder.fundo_id, tab: 'carteira' })}?classe=${holder.classe_id}`;

/** Posições: cada subclasse que tem o ativo, com a carteira de onde veio. */
function Holders({ asset }: { asset: AssetDetail }) {
  if (asset.detentores.length === 0) {
    return (
      <EmptyState title="Nenhum fundo detém este ativo">
        Na última carteira de cada subclasse até a data, o ativo não aparece.
      </EmptyState>
    );
  }
  return (
    <DataTable
      caption="Posições do ativo"
      rows={asset.detentores}
      getRowKey={(row) => `${row.carteira_id}-${row.descricao_na_carteira}-${row.valor}`}
      columns={[
        {
          key: 'fundo',
          header: 'Fundo',
          render: (row) => (
            <Link
              href={fundCarteiraHref(row)}
              className="text-primary underline-offset-2 hover:underline"
            >
              {row.fundo_nome}
            </Link>
          ),
        },
        { key: 'classe', header: 'Subclasse', render: (row) => row.classe_nome ?? '—' },
        {
          key: 'data',
          header: 'Data da posição',
          numeric: true,
          render: (row) => formatDate(row.data),
        },
        {
          key: 'quantidade',
          header: 'Quantidade',
          numeric: true,
          render: (row) => formatNumber(row.quantidade, 6),
        },
        { key: 'pu', header: 'PU', numeric: true, render: (row) => formatNumber(row.pu, 8) },
        {
          key: 'valor',
          header: 'Valor',
          numeric: true,
          render: (row) =>
            row.exposicao === 'propria' ? (
              formatCurrency(row.valor)
            ) : (
              <span className="inline-flex items-center gap-2">
                {formatCurrency(row.valor)}
                <Pill>intra-fundo</Pill>
              </span>
            ),
        },
      ]}
    />
  );
}
/** Cadastro: resumo de leitura; a edição fica em Cadastro › Instrumentos. */
function Registry({ id, query }: { id: string; query: string }) {
  const remote = useRemote(`${id}?${query}`, loadRegistry);
  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const instrument = remote.data;
  return (
    <div className="flex flex-col gap-6">
      <PanelSection
        title="Ficha"
        actions={
          <Link
            href={`/cadastro/instrumentos?instrumento=${instrument.id}`}
            className="inline-flex min-h-9 items-center rounded-full border border-hairline-input px-4 text-body-md text-ink hover:bg-canvas-soft"
          >
            Editar no Cadastro
          </Link>
        }
      >
        <FactList
          items={[
            ['Nome', instrument.nome],
            ['Categoria', vocabularyLabel(CATEGORY_LABELS, instrument.categoria)],
            ['Molde', vocabularyLabel(MOLD_LABELS, instrument.molde)],
            [
              'Emissor',
              instrument.emissor_cnpj ? (
                <span key="e" className="tnum">
                  {formatCnpj(instrument.emissor_cnpj)}
                </span>
              ) : null,
            ],
            ['Observações', instrument.observacoes],
          ]}
        />
      </PanelSection>
      <PanelSection title="Identificadores">
        <DataTable
          caption="Identificadores do ativo"
          rows={instrument.identificadores}
          getRowKey={(row) => `${row.tipo}-${row.valor}-${row.fonte}`}
          density="dense"
          emptyMessage="Nenhum identificador."
          columns={[
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => vocabularyLabel(IDENTIFIER_KIND_LABELS, row.tipo),
            },
            { key: 'valor', header: 'Valor', render: (row) => row.valor },
            {
              key: 'fonte',
              header: 'Fonte',
              render: (row) => SOURCE_LABELS[row.fonte] ?? row.fonte,
            },
            {
              key: 'visto',
              header: 'Visto',
              numeric: true,
              render: (row) =>
                row.visto_desde
                  ? `${formatDate(row.visto_desde)}${row.visto_ate ? ` a ${formatDate(row.visto_ate)}` : ''}`
                  : '—',
            },
          ]}
        />
      </PanelSection>
    </div>
  );
}

/**
 * A página do ativo (arquitetura de páginas › Página de entidade): caminho, cabeçalho,
 * números-chave e as abas com conteúdo (Panorama, Carteira › Detido por, Cadastro).
 */
export function AssetPage({
  id,
  tab,
  subTab,
  canManageAgenda = false,
}: {
  id: string;
  tab: AssetTab;
  /** A sub-aba (`governanca/historico`); sem ela, a padrão da aba. */
  subTab?: string;
  /** Criar evento, finalizar e guardar documento na Governança (`gerir_agenda`). */
  canManageAgenda?: boolean;
}) {
  const params = useSearchParams();
  const context = parseUrlContext(params);
  const contextQuery = toSearchParams({
    referenceDate: context.referenceDate,
    knownAt: context.knownAt,
  }).toString();
  const remote = useRemote(`${id}?${contextQuery}`, loadAsset);

  if (remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (remote?.status !== 'ready') return null;
  const asset = remote.data;
  const summary = asset.resumo;

  const definition = findEntity('ativo');
  const suffix = contextQuery ? `?${contextQuery}` : '';
  const tabs = (definition ? tabsForEntity(definition) : [])
    .filter((item) => isAssetTab(item.id))
    .map((item) => ({
      id: item.id,
      label: ASSET_TAB_LABELS[item.id as AssetTab] ?? item.label,
      href: `${entityHref({ entityType: 'ativo', id: asset.id, tab: item.id })}${suffix}`,
    }));
  const activeLabel = tabs.find((item) => item.id === tab)?.label;
  const subTabIds = assetSubTabs(tab);
  const activeSub = subTab && isAssetSubTab(tab, subTab) ? subTab : defaultAssetSubTab(tab);

  const figures: Figure[] = [
    {
      label: 'Posição total',
      value: summary ? formatMillions(summary.valor) : '—',
      context: summary ? undefined : 'Nenhum fundo detém na data',
    },
    {
      label: 'Fundos que detêm',
      value: summary ? formatNumber(summary.fundos) : '0',
      context: summary ? `${formatNumber(summary.classes)} subclasse(s)` : undefined,
    },
    {
      label: 'Quantidade',
      value: summary?.quantidade != null ? formatNumber(summary.quantidade, 2) : '—',
      context:
        summary && summary.quantidade === null ? 'Alguma posição veio sem quantidade' : undefined,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <EntityHeader
        path={[
          { label: 'Gestão', href: '/operacao' },
          { label: 'Ativos', href: `/operacao/ativos${suffix}` },
          { label: asset.nome ?? asset.id },
        ]}
        name={asset.nome ?? asset.id}
        seals={
          <>
            <Pill>Ativo</Pill>
            {asset.categoria ? (
              <Pill>{vocabularyLabel(CATEGORY_LABELS, asset.categoria)}</Pill>
            ) : null}
            {asset.classe_de_ativo ? (
              <Pill tone="gold">
                {asset.subclasse
                  ? `${asset.classe_de_ativo} › ${asset.subclasse}`
                  : asset.classe_de_ativo}
              </Pill>
            ) : null}
          </>
        }
      />
      <FiguresBand figures={figures} />
      <Tabs items={tabs} activeId={tab} label={`Abas de ${asset.nome ?? 'ativo'}`} />
      {subTabIds.length > 0 ? (
        <SubTabs
          label={`Sub-abas de ${activeLabel ?? ''}`}
          activeId={activeSub ?? ''}
          items={subTabIds.map((subId) => ({
            id: subId,
            label: ASSET_SUB_TAB_LABELS[subId] ?? subId,
            href: `${entityHref({ entityType: 'ativo', id: asset.id, tab })}/${subId}${suffix}`,
          }))}
        />
      ) : (
        <h2 className="text-heading-lg text-ink-heading">{activeLabel}</h2>
      )}
      {tab === 'panorama' ? <AssetPanorama asset={asset} query={contextQuery} /> : null}
      {tab === 'carteira' ? <Holders asset={asset} /> : null}
      {tab === 'governanca' && activeSub === 'agenda' ? (
        <AgendaWorkspace
          today={todayIso()}
          canManage={canManageAgenda}
          subject={{ kind: 'ativo', id: asset.id }}
        />
      ) : null}
      {tab === 'governanca' && activeSub === 'historico' ? (
        <SubjectHistory subject={{ kind: 'ativo', id: asset.id }} canManage={canManageAgenda} />
      ) : null}
      {tab === 'cadastro' ? <Registry id={asset.id} query={contextQuery} /> : null}
      {summary?.tem_intra_fundo ? (
        <p className="text-caption text-ink-mute">
          A participação intra-fundo (uma subclasse com cota de outra subclasse do mesmo fundo)
          aparece entre os detentores, mas fica fora da posição total.
        </p>
      ) : null}
    </div>
  );
}
