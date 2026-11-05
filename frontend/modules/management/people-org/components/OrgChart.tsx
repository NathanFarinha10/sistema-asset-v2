'use client';

import { Pill } from '@/shared/components/ui/Pill';
import { cn } from '@/shared/utils/cn';
import { formatCnpj, formatNumber } from '@/shared/utils/format';

import type { CatalogOption } from '../schemas/org.schemas';
import { KIND_LABELS, peopleUnder, type UnitNode } from '../utils/orgTree';

const labelOf = (options: CatalogOption[], id: string | null) =>
  options.find((o) => o.id === id)?.label ?? id ?? '';

/** Um cartão de unidade: nome, tipo, o que a define, pessoas e fundos; abre o painel. */
function UnitCard({
  node,
  specialties,
  areaKinds,
  selectedId,
  onOpen,
  compact = false,
}: {
  node: UnitNode;
  specialties: CatalogOption[];
  areaKinds: CatalogOption[];
  selectedId: string | null;
  onOpen: (id: string) => void;
  compact?: boolean;
}) {
  const { unit } = node;
  const detail =
    unit.tipo === 'gestora'
      ? formatCnpj(unit.cnpj)
      : unit.tipo === 'mesa'
        ? labelOf(specialties, unit.especialidade)
        : unit.tipo === 'area' && labelOf(areaKinds, unit.tipo_area) !== unit.nome
          ? labelOf(areaKinds, unit.tipo_area)
          : null;
  const desks = node.children.filter((c) => c.unit.tipo === 'mesa');
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-lg border bg-canvas p-4 shadow-level-1',
        selectedId === unit.id ? 'border-primary' : 'border-hairline'
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(unit.id)}
        className="flex flex-col items-start gap-1 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={`Abrir ${KIND_LABELS[unit.tipo].toLowerCase()} ${unit.nome}`}
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-heading-sm text-ink-heading">{unit.nome}</span>
          <Pill>{KIND_LABELS[unit.tipo]}</Pill>
        </span>
        {detail ? <span className="tnum text-caption text-ink-mute">{detail}</span> : null}
      </button>

      {!compact && node.people.length > 0 ? (
        <ul className="flex flex-col gap-1 text-body-md">
          {node.people.map((p) => (
            <li key={p.id} className="flex flex-wrap gap-x-2">
              <span className="text-ink">{p.nome}</span>
              <span className="text-ink-mute">· {p.cargo}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {compact ? (
        <span className="text-caption text-ink-mute">
          {formatNumber(peopleUnder(node))} pessoa(s)
          {node.funds.length > 0 ? ` · ${formatNumber(node.funds.length)} fundo(s)` : ''}
        </span>
      ) : null}
      {!compact && node.funds.length > 0 ? (
        <ul className="flex flex-col gap-1 text-caption text-ink-secondary">
          {node.funds.map((f) => (
            <li key={f.id}>
              {f.fundo_nome}
              {f.classe_nome ? ` (${f.classe_nome})` : ''} ·{' '}
              {f.papel === 'responsavel' ? 'responsável' : 'participante'}
              {f.parcela !== null ? ` · ${formatNumber(f.parcela, 2)}%` : ''}
            </li>
          ))}
        </ul>
      ) : null}

      {desks.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {desks.map((desk) => (
            <UnitCard
              key={desk.unit.id}
              node={desk}
              specialties={specialties}
              areaKinds={areaKinds}
              selectedId={selectedId}
              onOpen={onOpen}
              compact
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * O organograma do grupo: as gestoras numa faixa, as áreas abaixo, e as mesas dentro de cada
 * área (ADR 0012). Cada cartão abre a unidade no painel.
 */
export function OrgChart({
  group,
  orphans,
  specialties,
  areaKinds,
  selectedId,
  onOpen,
}: {
  group: UnitNode;
  orphans: UnitNode[];
  specialties: CatalogOption[];
  areaKinds: CatalogOption[];
  selectedId: string | null;
  onOpen: (id: string) => void;
}) {
  const managers = group.children.filter((c) => c.unit.tipo === 'gestora');
  // As áreas na ordem do catálogo (Investimentos primeiro), depois pelo nome.
  const areaRank = (node: UnitNode) => {
    const index = areaKinds.findIndex((a) => a.id === node.unit.tipo_area);
    return index === -1 ? areaKinds.length : index;
  };
  const areas = [
    ...group.children.filter((c) => c.unit.tipo === 'area'),
    ...managers.flatMap((m) => m.children.filter((c) => c.unit.tipo === 'area')),
  ].sort((a, b) => areaRank(a) - areaRank(b) || a.unit.nome.localeCompare(b.unit.nome, 'pt-BR'));
  const card = (node: UnitNode) => (
    <UnitCard
      key={node.unit.id}
      node={node}
      specialties={specialties}
      areaKinds={areaKinds}
      selectedId={selectedId}
      onOpen={onOpen}
    />
  );
  return (
    <div className="flex flex-col gap-6">
      {card({ ...group, children: [] })}
      <section className="flex flex-col gap-3" aria-label="Gestoras">
        <h3 className="micro-cap text-ink-mute">Gestoras</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {managers.map((m) => card({ ...m, children: [] }))}
        </div>
      </section>
      <section className="flex flex-col gap-3" aria-label="Áreas e mesas">
        <h3 className="micro-cap text-ink-mute">Áreas e mesas</h3>
        <div className="grid gap-4 lg:grid-cols-2">{areas.map(card)}</div>
      </section>
      {orphans.length > 0 ? (
        <section className="flex flex-col gap-3" aria-label="Unidades fora do lugar">
          <h3 className="micro-cap text-overdue">Sem unidade-mãe viva</h3>
          <div className="grid gap-4 md:grid-cols-2">{orphans.map(card)}</div>
        </section>
      ) : null}
    </div>
  );
}
