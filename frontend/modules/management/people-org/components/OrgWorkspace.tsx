'use client';

import { Plus } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';

import { Button } from '@/shared/components/ui/Button';
import { PanelSection } from '@/shared/components/ui/FactList';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';

import type { Organization } from '../schemas/org.schemas';
import { getOrganization } from '../services/org.service';
import { buildTree, type UnitNode } from '../utils/orgTree';

import { JobTitles } from './JobTitles';
import { NewUnitFlow } from './NewUnitFlow';
import { OrgChart } from './OrgChart';
import { UnitPanel } from './UnitPanel';

const loadOrganization = () => getOrganization();
const uuid = z.uuid();

/** Estado na URL: `?unidade=` (painel aberto) e `?nova=1` (fluxo "Nova unidade"). */
function useOrgUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const unit = uuid.safeParse(params.get('unidade'));
  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, {
      scroll: false,
    });
  };
  return {
    unitId: unit.success ? unit.data : null,
    creating: params.get('nova') === '1',
    openUnit: (id: string | null) => set('unidade', id),
    setCreating: (on: boolean) => set('nova', on ? '1' : null),
  };
}

/** A ação primária da página: abre "Nova unidade" (`?nova=1`). */
export function NewUnitButton() {
  const { setCreating } = useOrgUrl();
  return (
    <Button
      variant="primary"
      icon={<Plus size={16} aria-hidden="true" />}
      onClick={() => setCreating(true)}
    >
      Nova unidade
    </Button>
  );
}

const findNode = (nodes: UnitNode[], id: string): UnitNode | null => {
  for (const node of nodes) {
    if (node.unit.id === id) return node;
    const inside = findNode(node.children, id);
    if (inside) return inside;
  }
  return null;
};

/**
 * Gestão › Organização (ADR 0012): o organograma do grupo, com gestoras, áreas, mesas, pessoas
 * e fundos de cada mesa, e os cargos. Quem tem `editar_organizacao` muda tudo na própria tela.
 */
export function OrgWorkspace({ canEdit }: { canEdit: boolean }) {
  const { unitId, creating, openUnit, setCreating } = useOrgUrl();
  const [version, setVersion] = useState(0);
  const remote = useRemote(`organizacao#${version}`, loadOrganization);
  const refresh = () => setVersion((v) => v + 1);

  // Enquanto recarrega, a organização anterior continua na tela (o painel não some).
  const [last, setLast] = useState<Organization | null>(null);
  const fresh = remote?.status === 'ready' ? remote.data : null;
  if (fresh && fresh !== last) setLast(fresh);
  const org = fresh ?? last;

  if (!org && remote?.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (!org && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!org) return null;

  const { group, orphans } = buildTree(org);
  if (!group) {
    return (
      <EmptyState title="A organização ainda não foi carregada">
        Rode a carga inicial (npm run org:seed no backend) para criar o grupo, as gestoras, as áreas
        e as mesas de hoje.
      </EmptyState>
    );
  }
  const open = unitId ? findNode([group, ...orphans], unitId) : null;

  return (
    <section className="flex flex-col gap-8" aria-label="Organização">
      <OrgChart
        group={group}
        orphans={orphans}
        specialties={org.catalogos.especialidades}
        areaKinds={org.catalogos.tipos_de_area}
        selectedId={unitId}
        onOpen={(id) => openUnit(id)}
      />
      <PanelSection title="Cargos">
        <JobTitles
          titles={org.cargos}
          areaKinds={org.catalogos.tipos_de_area}
          canEdit={canEdit}
          onChanged={refresh}
        />
      </PanelSection>
      {open ? (
        <UnitPanel
          key={open.unit.id}
          node={open}
          org={org}
          canEdit={canEdit}
          onClose={() => openUnit(null)}
          onChanged={refresh}
        />
      ) : null}
      {canEdit ? (
        <NewUnitFlow
          open={creating}
          org={org}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            refresh();
          }}
        />
      ) : null}
    </section>
  );
}
