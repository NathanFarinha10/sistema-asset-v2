import { renderDeskPage } from '@/app/(hub)/(operacao)/_lib/deskPage';

export default function Page({ params }: { params: Promise<{ mesa: string; sub?: string[] }> }) {
  return renderDeskPage(params);
}
