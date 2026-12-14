import type { ReactNode } from 'react';

import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { DailyXmlReading } from '../services/dailyPortfolio.service';

export type ReadCard = DailyXmlReading['carteiras'][number];

const SITUATIONS = {
  publicada: 'Este dia já tem carteira publicada.',
  em_revisao: 'Este dia tem uma revisão em andamento, que será substituída.',
} as const;

/**
 * O que o XML diz de si: a data da carteira, o PL, a cota e se a leitura fecha. Quem usa decide o
 * que fazer com cada carteira (confirmar a data, escolher a de origem); aqui só se mostra.
 */
export function XmlReadingCard({
  card,
  actions,
  heading,
}: {
  card: ReadCard;
  actions?: ReactNode;
  heading: string;
}) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-hairline p-4">
      <h3 className="text-heading-md text-ink-heading">
        {heading} <span className="tnum">{formatDate(card.data)}</span>
      </h3>
      <FiguresBand
        compact
        figures={[
          { label: 'PL informado no XML', value: formatCurrency(card.pl) },
          { label: 'Cota no XML', value: formatNumber(card.cota, 8) },
          { label: 'Cotas', value: formatNumber(card.cotas, 6) },
          { label: 'Linhas', value: formatNumber(card.linhas) },
        ]}
      />
      {card.situacao ? <p role="status">{SITUATIONS[card.situacao]}</p> : null}
      {card.data_futura ? (
        <p role="alert" className="text-overdue">
          A data da carteira é futura: só se publica carteira de hoje ou de dias passados.
        </p>
      ) : null}
      {!card.pronta ? (
        <p role="alert" className="text-overdue">
          Há dados de leitura ou cadastro pendentes nesta carteira. Corrija-os e envie o XML de
          novo.
          {card.problemas.length ? ` ${card.problemas.join(' ')}` : ''}
        </p>
      ) : null}
      {card.pronta && !card.fecha ? (
        <p className="text-overdue">
          O PL, a cota e os ativos do XML não fecham entre si
          {card.problemas.length ? `: ${card.problemas.join(' ')}` : '.'} Dá para seguir e ajustar a
          carteira na revisão.
        </p>
      ) : null}
      {actions}
    </article>
  );
}
