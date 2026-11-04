import type { BreadcrumbItem } from '@/shared/components/ui/Breadcrumb';
import { entityHref, type EntityTypeId } from '@/shared/config/navigation';

import { EXAMPLE_ENTITIES } from '../data/entities';
import type { ExampleEntity } from '../types';

export function findExampleEntity(type: EntityTypeId, id: string): ExampleEntity | null {
  return EXAMPLE_ENTITIES.find((entity) => entity.type === type && entity.id === id) ?? null;
}

/** Endereço da entidade de exemplo, já com a aba. */
export function exampleEntityHref(entity: ExampleEntity, tab?: string): string {
  return entityHref({ entityType: entity.type, id: entity.id, tab, parentId: entity.parentId });
}

/** O caminho na cadeia: Gestora › Fundo › Ativo › Lastro, terminando na própria entidade. */
export function exampleBreadcrumb(entity: ExampleEntity): BreadcrumbItem[] {
  const ancestors = entity.chain
    .map((ref) => findExampleEntity(ref.type, ref.id))
    .filter((found): found is ExampleEntity => found !== null)
    .map((found) => ({ label: found.name, href: exampleEntityHref(found) }));
  return [...ancestors, { label: entity.name }];
}
