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

const LINE = 'border-hairline-input';

/** Qual é a posição do filho entre os irmãos: define como a linha vertical da cadeia o encontra. */
type Place = 'only' | 'first' | 'middle' | 'last';

const placeOf = (index: number, total: number): Place => {
  if (total === 1) return 'only';
  if (index === 0) return 'first';
  return index === total - 1 ? 'last' : 'middle';
};

/** A linha vertical que liga os irmãos; do primeiro e do último ela cobre só a metade de dentro. */
const VERTICAL: Record<Place, string> = {
  only: 'hidden',
  first: 'top-1/2 h-1/2',
  middle: 'top-0 h-full',
  last: 'top-0 h-1/2',
};

function Card({ node, root }: { node: OrganogramNode; root: boolean }) {
  return (
    <div className="flex w-72 shrink-0 flex-col gap-1 rounded-lg border border-hairline bg-canvas px-3 py-2 shadow-level-1">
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
            {node.percentual_efetivo === null ? 'incompleta' : formatStake(node.percentual_efetivo)}
          </span>
        </span>
      )}
      {node.outros_socios.length > 0 ? (
        <p className="tnum text-caption text-ink-mute">
          Outros sócios:{' '}
          {node.outros_socios
            .map((p) => `${p.nome}${p.percentual === null ? '' : ` ${formatStake(p.percentual)}`}`)
            .join(' · ')}
          {node.falta_para_100 !== null && node.falta_para_100 > 0
            ? ` · falta ${formatStake(node.falta_para_100)} para 100%`
            : ''}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Um degrau da cadeia, da esquerda para a direita: o cartão, e à direita o que ele detém, cada
 * filho ligado por uma linha em cotovelo.
 */
function Node({
  node,
  root = false,
  place = 'only',
}: {
  node: OrganogramNode;
  root?: boolean;
  place?: Place;
}) {
  return (
    <li className={`relative flex items-center ${root ? '' : 'py-1 pl-6'}`}>
      {root ? null : (
        <>
          <span aria-hidden className={`absolute left-0 top-1/2 w-6 border-t ${LINE}`} />
          <span aria-hidden className={`absolute left-0 border-l ${LINE} ${VERTICAL[place]}`} />
        </>
      )}
      <Card node={node} root={root} />
      {node.detem.length > 0 ? (
        <>
          <span aria-hidden className={`w-6 shrink-0 border-t ${LINE}`} />
          <ul className="flex flex-col">
            {node.detem.map((child, index) => (
              <Node
                key={`${child.instrumento_id}${child.percentual}`}
                node={child}
                place={placeOf(index, node.detem.length)}
              />
            ))}
          </ul>
        </>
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
  const { raizes } = remote.data;

  if (raizes.length === 0) {
    return (
      <EmptyState title="Nenhuma cadeia de participação no Cadastro">
        O quadro societário dos instrumentos de participação (Cadastro › Ativos › Participação) é o
        que desenha este organograma.
      </EmptyState>
    );
  }
  return (
    <div className="overflow-x-auto pb-2">
      <ul className="flex w-max min-w-full flex-col gap-6" aria-label="Cadeia de participação">
        {raizes.map((root) => (
          <Node key={root.instrumento_id} node={root} root />
        ))}
      </ul>
    </div>
  );
}
