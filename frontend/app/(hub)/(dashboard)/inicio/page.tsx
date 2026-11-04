import { DraftPage } from '@/app/(hub)/_components/DraftPage';
import { HouseOverviewExample } from '@/modules/investment/examples';
import { AtmosphericBand } from '@/shared/components/ui/AtmosphericBand';
import { findPageByPath } from '@/shared/config/navigation';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const located = findPageByPath('/inicio');
  if (!located) return null;

  return (
    <div className="flex flex-col gap-6">
      {/* O topo do Dashboard Geral é o outro lugar da faixa atmosférica (DESIGN.md). */}
      <AtmosphericBand>
        <p className="micro-cap opacity-80">Dashboard Geral</p>
        <p className="mt-2 text-display-xl">Como está a casa hoje</p>
      </AtmosphericBand>
      <DraftPage page={located.page} searchParams={await searchParams}>
        <HouseOverviewExample />
      </DraftPage>
    </div>
  );
}
