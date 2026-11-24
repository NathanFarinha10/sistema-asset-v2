import { renderDeskPage } from '@/app/(hub)/(operacao)/_lib/deskPage';

/** Operação › Mesas › Real Estate › Carteira e Risco (rascunho); as ferramentas têm página própria. */
export default async function Page({ params }: { params: Promise<{ aba: string }> }) {
  const { aba } = await params;
  return renderDeskPage(Promise.resolve({ mesa: 'real-estate', sub: [aba] }));
}
