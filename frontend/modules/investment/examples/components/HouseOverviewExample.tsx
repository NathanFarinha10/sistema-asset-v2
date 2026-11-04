import { Card } from '@/shared/components/ui/Card';
import { ExampleBadge } from '@/shared/components/ui/Pill';

import { findExampleEntity } from '../utils/entities';
import { FiguresWithProvenance } from './FiguresWithProvenance';

/** Visão da gestora com dado de exemplo: o destaque escuro e os números-chave. */
export function HouseOverviewExample() {
  const house = findExampleEntity('gestora', 'gestora-exemplo');
  if (!house) return null;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h2 className="text-heading-md text-ink-heading">Como a visão vai ficar</h2>
        <ExampleBadge />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_1fr]">
        <Card tone="featured" title="AUM da casa" description="Todas as gestoras, em 30/09/2026">
          <p className="tnum text-figure-xl">{house.figures[0]?.value}</p>
          <p className="tnum mt-2 text-caption text-sidebar-ink-mute">
            {house.figures[0]?.context}
          </p>
        </Card>
        <FiguresWithProvenance figures={house.figures.slice(1)} owner={house.name} />
      </div>
    </section>
  );
}
