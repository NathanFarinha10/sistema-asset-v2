'use client';

import Link from 'next/link';
import { useState } from 'react';

import { ContextDateControl } from '@/shared/components/ui/ContextDateControl';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { Tabs } from '@/shared/components/ui/Tabs';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import { getEquityProject } from '../services/equity.service';
import { parseTab, phaseLabel, visibleTabs } from '../utils/equityView';

import { useEquityQuery } from './EquityDashboard';
import { ProjectAnalysis, ProjectCadastro, ProjectOverview, ProjectPortfolio } from './ProjectTabs';
import { projectHref } from './TrackRecordTable';

/** O loader é estável (fora do componente): a chave diz o empreendimento e o contexto. */
const load = (key: string) => {
  const [path] = key.split('#');
  const [projectId, text = ''] = path.split('?');
  return getEquityProject(projectId, new URLSearchParams(text));
};

/**
 * A página de um empreendimento do Equity (pacote real-estate-equity, regra 1.10), com as abas de
 * entidade: Panorama, Quadro Societário, Análise (obra, fluxo e projeção) e Cadastro. A aba sem
 * conteúdo não aparece. O nome do empreendimento divide a linha com a data de referência, e a cidade,
 * o VGV e as unidades vêm em cartões antes das abas.
 */
export function EquityProjectPage({
  id,
  tab,
  canAdjust = false,
}: {
  id: string;
  tab?: string;
  canAdjust?: boolean;
}) {
  const baseQuery = useEquityQuery();
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}?${baseQuery}#${version}`, load);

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
  const candidates: [string, string | null][] = [
    ['Cidade', dados?.cidade && dados.uf ? `${dados.cidade}/${dados.uf}` : (dados?.cidade ?? null)],
    ['VGV', dados?.vgv ? formatCurrency(dados.vgv) : null],
    ['Unidades', dados?.unidades ? formatNumber(dados.unidades) : null],
  ];
  const facts = candidates.filter((fact): fact is [string, string] => fact[1] !== null);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-display-lg text-ink-heading">{project.empreendimento.nome}</h2>
          {dados?.fase ? <Pill tone="gold">{phaseLabel(dados.fase)}</Pill> : null}
        </div>
        <ContextDateControl />
      </header>

      {facts.length > 0 ? (
        <dl className="flex flex-wrap gap-3">
          {facts.map(([label, value]) => (
            <div
              key={label}
              className="flex min-w-[8rem] flex-col gap-0.5 rounded-lg border border-hairline bg-canvas px-4 py-2.5 shadow-level-1"
            >
              <dt className="micro-cap text-ink-mute">{label}</dt>
              <dd className="tnum text-body-md font-medium text-ink-heading">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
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
      {active === 'analise' ? (
        <ProjectAnalysis
          project={project}
          id={id}
          canAdjust={canAdjust}
          onChanged={() => setVersion((v) => v + 1)}
        />
      ) : null}
      {active === 'cadastro' ? <ProjectCadastro project={project} id={id} /> : null}
    </div>
  );
}
