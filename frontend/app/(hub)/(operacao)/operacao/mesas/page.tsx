import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { Card } from '@/shared/components/ui/Card';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { allPages, deskPage, findPageByPath } from '@/shared/config/navigation';
import { parseUrlContext, toSearchParams } from '@/shared/lib/urlContext';

const ROUTE = '/operacao/mesas';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Operação › Mesas: as cinco mesas lado a lado. Com uma mesa escolhida no seletor, a página
 * dela abre direto: o grupo Mesas da faixa tem uma página só, e o seletor é a troca de mesa.
 */
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const located = findPageByPath(ROUTE);
  if (!located || located.page.route !== ROUTE) notFound();
  const { page } = located;

  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value);
  }
  const context = parseUrlContext(params);
  const query = toSearchParams({ ...context, flow: null }).toString();
  const withQuery = (route: string) => (query ? `${route}?${query}` : route);

  const chosen = deskPage(context.desk);
  if (chosen) redirect(withQuery(chosen.route));

  const desks = allPages()
    .map((item) => item.page)
    .filter((item) => item.desk);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={page.label}
        question={page.question}
        badges={<Pill tone="gold">Rascunho</Pill>}
      />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {desks.map((desk) => (
          <li key={desk.id}>
            <Link
              href={withQuery(desk.route)}
              className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Card
                title={desk.label}
                description={desk.question}
                className="h-full transition-colors hover:border-primary"
              >
                {desk.tools && desk.tools.length > 0 ? (
                  <p className="text-caption text-ink-mute">
                    {desk.tools.map((tool) => tool.label).join(' · ')}
                  </p>
                ) : null}
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
