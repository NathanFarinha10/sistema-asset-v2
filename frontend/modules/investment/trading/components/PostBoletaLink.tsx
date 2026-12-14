'use client';

import { Plus } from 'lucide-react';

import { ButtonLink } from '@/shared/components/ui/ButtonLink';

import { POST_BOLETA_HREF } from '../utils/boletaBoardView';

/** A ação primária da página: a boleta nasce no Livro de transações, no fluxo "Lançar". */
export function PostBoletaLink() {
  return (
    <ButtonLink
      variant="primary"
      href={POST_BOLETA_HREF}
      icon={<Plus size={16} aria-hidden="true" />}
    >
      Lançar boleta
    </ButtonLink>
  );
}
