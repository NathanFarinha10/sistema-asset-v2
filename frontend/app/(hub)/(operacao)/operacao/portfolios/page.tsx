import { renderListPage } from '@/app/(hub)/(operacao)/_lib/operacaoRoutes';

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return renderListPage('/operacao/portfolios', searchParams);
}
