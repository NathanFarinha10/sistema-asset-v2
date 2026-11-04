import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { InstrumentCatalog } from '@/modules/registration/instruments';
import { DraftActions } from '@/shared/components/ui/DraftCard';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { LoadingSkeleton } from '@/shared/components/ui/States';
import { findPageByPath } from '@/shared/config/navigation';

/** Cadastro › Instrumentos: a primeira tela com dado real (pacote cadastro-mestre). */
export default function Page() {
  const located = findPageByPath('/cadastro/instrumentos');
  if (!located) notFound();
  const { page } = located;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        // As ações (novo, unir, separar) entram com os fluxos de escrita; por ora, desativadas.
        actions={page.actions.length > 0 ? <DraftActions actions={page.actions} /> : null}
      />
      <Suspense fallback={<LoadingSkeleton variant="table" rows={8} />}>
        <InstrumentCatalog />
      </Suspense>
    </div>
  );
}
