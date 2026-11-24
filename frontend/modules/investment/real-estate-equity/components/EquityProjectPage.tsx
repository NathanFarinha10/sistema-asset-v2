'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import { getEquityProject } from '../services/equity.service';
import { parseTab, phaseLabel, visibleTabs } from '../utils/equityView';

import { useEquityQuery } from './EquityDashboard';
import {
  ProjectAnalysis,
  ProjectCadastro,
  ProjectOverview,
  ProjectPortfolio,
  ProjectResults,
} from './ProjectTabs';
import { projectHref } from './TrackRecordTable';

const DEFAULT_RATE = 15;

/** O loader é estável (fora do componente): a chave diz o empreendimento e o contexto. */
const load = (key: string) => {
  const [projectId, text = ''] = key.split('?');
  return getEquityProject(projectId, new URLSearchParams(text));
};

/**
 * A página de um empreendimento do Equity (pacote real-estate-equity, regra 1.10), com as abas de
 * entidade: Panorama, Carteira (o quadro societário), Análise (obra, fluxo e projeção), Resultados
 * (rentabilidade, capital modelado, NAV e DCF) e Cadastro. A aba sem conteúdo não aparece.
 */
export function EquityProjectPage({ id, tab }: { id: string; tab?: string }) {
  const baseQuery = useEquityQuery();
  const [rate, setRate] = useState(DEFAULT_RATE);
  const query = new URLSearchParams(baseQuery);
  if (rate !== DEFAULT_RATE) query.set('taxa', String(rate));
  const remote = useRemote(`${id}?${query.toString()}`, load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return (
      <ErrorState code={remote.code}>
        {remote.message}{' '}
        <Link
          href="/operacao/real-estate-equity/empreendimentos"
          className="text-primary underline"
        >
          Voltar aos empreendimentos
        </Link>
      </ErrorState>
    );

  const project = remote.data;
  const active = parseTab(tab, project);
  const { dados } = project.empreendimento;
  const context = baseQuery ? `?${baseQuery}` : '';

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <nav aria-label="Caminho" className="text-caption text-ink-mute">
          <Link href="/operacao/real-estate-equity" className="hover:text-ink">
            Real Estate Equity
          </Link>{' '}
          ›{' '}
          <Link href="/operacao/real-estate-equity/empreendimentos" className="hover:text-ink">
            Empreendimentos
          </Link>
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-heading-xl text-ink-heading">{project.empreendimento.nome}</h2>
          {dados?.fase ? <Pill tone="gold">{phaseLabel(dados.fase)}</Pill> : null}
        </div>
        <p className="tnum text-body-md text-ink-mute">
          {[
            dados?.cidade && dados.uf ? `${dados.cidade}/${dados.uf}` : (dados?.cidade ?? null),
            dados?.vgv ? `VGV ${formatCurrency(dados.vgv)}` : null,
            dados?.unidades ? `${formatNumber(dados.unidades)} unidades` : null,
          ]
            .filter(Boolean)
            .join(' · ') || 'Sem dados do projeto na planilha'}
        </p>
      </header>

      <Tabs
        label="Abas do empreendimento"
        activeId={active}
        items={visibleTabs(project).map((item) => ({
          id: item.id,
          label: item.label,
          href: `${projectHref(id, item.id === 'panorama' ? undefined : item.id)}${context}`,
        }))}
      />

      {active === 'panorama' ? <ProjectOverview project={project} /> : null}
      {active === 'carteira' ? <ProjectPortfolio project={project} /> : null}
      {active === 'analise' ? <ProjectAnalysis project={project} /> : null}
      {active === 'resultados' ? (
        <ProjectResults project={project} rate={rate} onRateChange={setRate} />
      ) : null}
      {active === 'cadastro' ? <ProjectCadastro project={project} id={id} /> : null}
    </div>
  );
}
