import { notFound } from 'next/navigation';

import { MetricsCatalog } from '@/modules/management/metrics-catalog';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { findPageByPath } from '@/shared/config/navigation';

const ROUTE = '/gestao/metricas';

/** Gestão › Catálogo de métricas (ADR 0008). */
export default function Page() {
  const located = findPageByPath(ROUTE);
  if (!located) notFound();
  const { page } = located;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={page.label} question={page.question} />
      <MetricsCatalog />
    </div>
  );
}
