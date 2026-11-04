import { redirectToFirstTab } from '@/app/(hub)/(operacao)/_lib/operacaoRoutes';

export default function Page({ params }: { params: Promise<{ id: string; classe: string }> }) {
  return redirectToFirstTab('classe', params);
}
