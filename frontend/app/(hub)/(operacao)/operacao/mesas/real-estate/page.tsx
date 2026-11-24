import { renderDeskPage } from '@/app/(hub)/(operacao)/_lib/deskPage';

/** Operação › Mesas › Real Estate: o Panorama é o dashboard do Equity. */
export default function Page() {
  return renderDeskPage(Promise.resolve({ mesa: 'real-estate' }));
}
