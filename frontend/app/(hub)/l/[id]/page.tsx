import { redirect } from 'next/navigation';

import { entityHref } from '@/shared/config/navigation';

// Rota curta para e-mail e relatório (ADR 0009).
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(entityHref({ entityType: 'lastro', id }));
}
