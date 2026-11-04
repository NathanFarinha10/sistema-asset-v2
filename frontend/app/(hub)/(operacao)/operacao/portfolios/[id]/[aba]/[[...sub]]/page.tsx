import {
  renderEntityPage,
  type EntityRouteParams,
} from '@/app/(hub)/(operacao)/_lib/operacaoRoutes';

export default function Page({
  params,
  searchParams,
}: {
  params: Promise<EntityRouteParams>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return renderEntityPage('portfolio', params, searchParams);
}
