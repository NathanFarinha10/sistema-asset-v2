'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { FilterChips } from '@/shared/components/ui/FilterChips';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import type { Classification } from '../schemas/classification.schemas';
import { getClassification } from '../services/classification.service';
import { isSection, SECTIONS, type SectionId } from '../utils/classificationView';

import {
  AssetsSection,
  CategoryDefaultsSection,
  DeskOverridesSection,
  FundMandatesSection,
} from './AssignmentSections';
import { AssetClassesSection, OtherAxesSection } from './TaxonomySections';

const loadClassification = () => getClassification();

const INTROS: Record<SectionId, string> = {
  classes:
    'A árvore de classes de ativo e subclasses, cada uma com a mesa padrão. A regra da subclasse vence a da classe de ativo; sem regra, a posição fica com a mesa de antes.',
  eixos: 'Os outros eixos da classificação: listas de valores, sem árvore.',
  categorias:
    'A classe de ativo que cada categoria de instrumento recebe por padrão. O ativo que fugir do padrão ganha uma exceção.',
  ativos:
    'Cada ativo com a classe de ativo que resulta e de onde ela veio. A exceção vence o padrão da categoria.',
  fundos: 'A classe de ativo do mandato de cada fundo, ao lado do tipo ANBIMA.',
  mesas:
    'O ativo que, num fundo, é de outra mesa que não a da regra da classe de ativo. O mesmo ativo pode ser de mesas diferentes em fundos diferentes.',
};

/**
 * Cadastro › Classificações (ADR 0012, fase 2): classes de ativo e os outros eixos, os padrões,
 * as exceções, os mandatos e as regras de mesa. "Classe de ativo" é sempre por extenso.
 */
export function ClassificationWorkspace({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get('aba');
  const section: SectionId = isSection(raw) ? raw : 'classes';
  const [version, setVersion] = useState(0);
  const remote = useRemote(`classificacao#${version}`, loadClassification);
  const refresh = () => setVersion((v) => v + 1);

  // Enquanto recarrega depois de uma mudança, a classificação anterior continua na tela.
  const [last, setLast] = useState<Classification | null>(null);
  const fresh = remote?.status === 'ready' ? remote.data : null;
  if (fresh && fresh !== last) setLast(fresh);
  const data = fresh ?? last;

  const go = (id: SectionId) => {
    const next = new URLSearchParams(params.toString());
    if (id === 'classes') next.delete('aba');
    else next.set('aba', id);
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };

  if (!data && remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (!data && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!data) return null;

  const props = { data, canEdit, onChanged: refresh };
  return (
    <section className="flex flex-col gap-5" aria-label="Classificações">
      <FilterChips<SectionId>
        label="Parte da classificação"
        value={section}
        onChange={go}
        options={SECTIONS.map((s) => ({ id: s.id, label: s.label, count: null }))}
      />
      <p className="text-body-md text-ink-secondary">{INTROS[section]}</p>
      {section === 'classes' ? <AssetClassesSection {...props} /> : null}
      {section === 'eixos' ? <OtherAxesSection {...props} /> : null}
      {section === 'categorias' ? <CategoryDefaultsSection {...props} /> : null}
      {section === 'ativos' ? <AssetsSection {...props} /> : null}
      {section === 'fundos' ? <FundMandatesSection {...props} /> : null}
      {section === 'mesas' ? <DeskOverridesSection {...props} /> : null}
    </section>
  );
}
