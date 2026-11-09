import { notFound } from 'next/navigation';

import { NewPanelButton, PanelsList } from '@/modules/management/panels';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/inicio/paineis';

/** Dashboard Geral › Painéis salvos (pacote dashboard-geral, fase C). */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} actions={<NewPanelButton />} />
      <PanelsList />
    </div>
  );
}
