import type { ReactNode } from 'react';

import { DraftActions, DraftCard } from '@/shared/components/ui/DraftCard';
import { Pill } from '@/shared/components/ui/Pill';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import type { NavPage } from '@/shared/config/navigation';
import { parseUrlContext, todayIso } from '@/shared/lib/urlContext';
import { formatDate } from '@/shared/utils/format';

export interface DraftPageProps {
  page: NavPage;
  searchParams: Record<string, string | string[] | undefined>;
  /** Detalhe aberto a partir da página (`/operacao/trading/comite/:id`). */
  detailId?: string;
  /** Dado de exemplo, só onde ajuda a enxergar a tela. */
  children?: ReactNode;
}

function toParams(searchParams: DraftPageProps['searchParams']): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === 'string') params.set(key, value);
  }
  return params;
}

/**
 * O rascunho de toda página do mapa (estrutura-inicial.md › Páginas de rascunho): título,
 * pergunta, o conteúdo previsto e as ações desativadas.
 */
export function DraftPage({ page, searchParams, detailId, children }: DraftPageProps) {
  const { referenceDate } = parseUrlContext(toParams(searchParams));
  const notToday = referenceDate !== null && referenceDate !== todayIso();
  const title = detailId ? `${page.label} › ${detailId}` : page.label;
  const content =
    page.content ??
    (page.entity
      ? `Lista-grade com agrupamento, totais e colunas escolhidas; cada linha abre a página da entidade. Obedece à mesa e à data da faixa.`
      : page.tools
        ? `Espaço de trabalho da mesa: Panorama, Carteira e Risco, mais as ferramentas ${page.tools.map((tool) => tool.label).join(', ')}.`
        : 'Conteúdo descrito em docs/referencia/arquitetura-de-paginas.md.');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={title}
        question={page.question}
        badges={
          <>
            <Pill tone="gold">Rascunho</Pill>
            {page.comingSoon ? <Pill>Em breve</Pill> : null}
            {notToday ? (
              <span className="tnum flex items-center gap-1.5 text-caption text-gold-ink">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />
                em {formatDate(referenceDate)}
              </span>
            ) : null}
          </>
        }
        actions={page.actions.length > 0 ? <DraftActions actions={page.actions} /> : null}
      />
      <DraftCard content={content} />
      {children}
    </div>
  );
}
