import { Pill } from '@/shared/components/ui/Pill';

import type { ProfileSuggestion } from '../schemas/profile.schemas';
import { suggestionSource, suggestionTag } from '../utils/profileView';

/**
 * A marca do valor que ainda não é ficha: veio do XML do administrador (ou da servicer) e espera
 * a conferência de alguém. Acompanha o valor onde ele aparece sem estar salvo.
 */
export function SuggestionTag({ suggestion }: { suggestion: ProfileSuggestion }) {
  return (
    <span
      title={`Sugestão do ${suggestionSource(suggestion)}. Ainda não está salva na ficha: confira e salve em Características.`}
    >
      <Pill tone="tag">{suggestionTag(suggestion)}</Pill>
    </span>
  );
}
