'use client';

import Link from 'next/link';

import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import type { OrganogramNode } from '../schemas/equity.schemas';
import { getOrganogram } from '../services/equity.service';
import { formatStake } from '../utils/equityView';

import { useEquityQuery } from './EquityDashboard';
import { projectHref } from './TrackRecordTable';

const load = (key: string) => getOrganogram(new URLSearchParams(key));

function Node({ node, root = false }: { node: OrganogramNode; root?: boolean }) {
  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-col gap-1 rounded-lg border border-hairline bg-canvas px-4 py-3 shadow-level-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          {node.empreendimento_id ? (
            <Link
              href={projectHref(node.empreendimento_id)}
              className="text-body-md font-medium text-primary underline-offset-2 hover:underline"
            >
              {node.nome}
            </Link>
          ) : (
            <span className="text-body-md font-medium text-ink-heading">{node.nome}</span>
          )}
          {root ? (
            <span className="text-caption text-ink-mute">Topo da cadeia</span>
          ) : (
            <span className="tnum text-caption text-ink-secondary">
              Direta{' '}
              <span className="font-medium text-ink">
                {node.percentual === null ? 'não informada' : formatStake(node.percentual)}
              </span>{' '}
              · Efetiva{' '}
              <span className="font-medium text-ink">
                {node.percentual_efetivo === null
                  ? 'incompleta'
                  : formatStake(node.percentual_efetivo)}
              </span>
            </span>
          )}
        </div>
        {node.outros_socios.length > 0 ? (
          <p className="tnum text-caption text-ink-mute">
            Outros sócios:{' '}
            {node.outros_socios
              .map(
                (p) => `${p.nome}${p.percentual === null ? '' : ` ${formatStake(p.percentual)}`}`
              )
              .join(' · ')}
            {node.falta_para_100 !== null && node.falta_para_100 > 0
              ? ` · falta ${formatStake(node.falta_para_100)} para 100%`
              : ''}
          </p>
        ) : null}
      </div>
      {node.detem.length > 0 ? (
        <ul className="ml-4 flex flex-col gap-2 border-l border-hairline-input pl-4">
          {node.detem.map((child) => (
            <Node key={`${child.instrumento_id}${child.percentual}`} node={child} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * Operação › Monitoramento › Real Estate Equity › Organograma: a cadeia de participação desenhada A PARTIR DO
 * CADASTRO (decisão de 24/11/2026), não uma prancha livre. Quem detém quem vem do quadro societário
 * dos instrumentos, com vigência; corrigir o desenho é corrigir o quadro no Cadastro. A efetiva é o
 * produto dos percentuais ao longo do caminho e fica "incompleta" onde falta um percentual.
 */
export function EquityOrganogram() {
  const remote = useRemote(useEquityQuery(), load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const { raizes, degraus_sem_percentual: withoutPct } = remote.data;

  if (raizes.length === 0) {
    return (
      <EmptyState title="Nenhuma cadeia de participação no Cadastro">
        O quadro societário dos instrumentos de participação (Cadastro › Instrumentos ›
        Participação) é o que desenha este organograma.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {withoutPct > 0 ? (
        <p
          role="status"
          className="rounded-lg border border-hairline bg-canvas-soft px-4 py-3 text-body-md text-ink-secondary"
        >
          {withoutPct} degraus da cadeia estão sem percentual (a fatia da HDI em cada holding não
          consta nos dados do sistema anterior): a participação efetiva fica incompleta até alguém
          informá-los em{' '}
          <Link
            href="/cadastro/instrumentos?categoria=participacao"
            className="text-primary underline"
          >
            Cadastro › Instrumentos › Participação
          </Link>
          .
        </p>
      ) : null}
      <ul className="flex flex-col gap-4" aria-label="Cadeia de participação">
        {raizes.map((root) => (
          <Node key={root.instrumento_id} node={root} root />
        ))}
      </ul>
    </div>
  );
}
