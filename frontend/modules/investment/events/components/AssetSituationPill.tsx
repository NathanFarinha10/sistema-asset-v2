import { Pill } from '@/shared/components/ui/Pill';

import { SITUATION_TEXT, assetSituation, type AnnulFields } from '../utils/assetEvents';

/** Situação do evento: lançado é neutro; anulado e anulação pedida chamam atenção em dourado. */
export function AssetSituationPill({ event }: { event: AnnulFields }) {
  const situation = assetSituation(event);
  return (
    <Pill tone={situation === 'launched' ? 'neutral' : 'gold'}>{SITUATION_TEXT[situation]}</Pill>
  );
}
