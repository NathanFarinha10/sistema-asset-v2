'use client';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { PropertyDetail } from '../schemas/realEstate.schemas';
import { eventSummary, isReversible } from '../utils/realEstateView';

type TimelineItem = PropertyDetail['linha_do_tempo'][number];

/**
 * A linha do tempo do imóvel: tudo o que aconteceu com ele, do mais novo ao mais antigo. Os fatos
 * (propostas, venda, locação, despesas e custos, débitos, demandas judiciais, parcelas, anotações) e
 * o que a carteira conta entram sozinhos; o analista acrescenta o que quiser com uma anotação.
 * Errou, estorna: nada se apaga.
 */
export function PropertyTimeline({
  items,
  canManage,
  onAdd,
  onReverse,
}: {
  items: TimelineItem[];
  canManage: boolean;
  onAdd: () => void;
  onReverse: (item: TimelineItem) => void;
}) {
  return (
    <PanelSection title="Linha do tempo">
      {canManage ? (
        <div>
          <Button size="sm" onClick={onAdd}>
            Adicionar evento
          </Button>
        </div>
      ) : null}
      {items.length === 0 ? (
        <p className="text-body-md text-ink-mute">Nenhum evento registrado.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex flex-col gap-0.5 border-l-2 pl-3 ${
                item.estornado ? 'border-hairline opacity-60' : 'border-gold'
              }`}
            >
              <span className="text-body-md text-ink">
                {item.rotulo}
                {item.estornado ? (
                  <span className="text-caption text-ink-mute"> · estornado</span>
                ) : null}
              </span>
              <span className="text-caption text-ink-secondary">
                {eventSummary(item.tipo, item.detalhes, formatCurrency)}
              </span>
              <span className="tnum text-caption text-ink-mute">
                {formatDate(item.data ?? item.registrado_em)}
                {item.registrado_por ? ` · ${item.registrado_por}` : ''}
                {item.aprovado_por ? ` · aprovado por ${item.aprovado_por}` : ''}
                {item.motivo_do_estorno ? ` · ${item.motivo_do_estorno}` : ''}
              </span>
              {canManage && !item.estornado && isReversible(item.tipo) ? (
                <button
                  type="button"
                  className="self-start text-caption text-primary underline-offset-2 hover:underline"
                  onClick={() => onReverse(item)}
                >
                  Estornar
                </button>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </PanelSection>
  );
}
