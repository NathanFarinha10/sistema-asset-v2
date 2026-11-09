import { Suspense } from 'react';

import { PanelPage } from '@/modules/management/panels';
import { LoadingSkeleton } from '@/shared/components/ui/States';

/** Dashboard Geral › Painel salvo: o link que se compartilha. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<LoadingSkeleton variant="page" />}>
      <PanelPage id={id} />
    </Suspense>
  );
}
