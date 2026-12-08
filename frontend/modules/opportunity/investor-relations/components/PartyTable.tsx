'use client';

import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { formatDate } from '@/shared/utils/format';

import type { PartyItem } from '../schemas/relation.schemas';
import { STATUS_LABEL, STATUS_TONE } from '../utils/relationView';

const tags = (items: { id: string; nome: string | null }[]) =>
  items.length === 0 ? null : (
    <span className="flex flex-wrap gap-1">
      {items.map((i) => (
        <Pill key={i.id} tone="tag">
          {i.nome ?? i.id}
        </Pill>
      ))}
    </span>
  );

const COLUMNS: DataTableColumn<PartyItem>[] = [
  { key: 'nome', header: 'Nome', render: (p) => <span className="text-body-md">{p.nome}</span> },
  { key: 'instituicoes', header: 'Instituições', render: (p) => tags(p.instituicoes) },
  { key: 'tipo', header: 'Tipo de player', render: (p) => p.tipo_player_nome },
  { key: 'areas', header: 'Área de atuação', render: (p) => tags(p.areas) },
  { key: 'classificacao', header: 'Classificação', render: (p) => p.classificacao_nome },
  { key: 'etapa', header: 'Etapa', render: (p) => p.etapa_nome },
  {
    key: 'contatos',
    header: 'Contatos',
    numeric: true,
    render: (p) => String(p.contatos),
  },
  {
    key: 'ultima',
    header: 'Última interação',
    numeric: true,
    render: (p) => (p.ultima_interacao ? formatDate(p.ultima_interacao.slice(0, 10)) : null),
  },
  {
    key: 'status',
    header: 'Status',
    render: (p) => <Pill tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Pill>,
  },
];

/** A lista-grade das relações: a mesma no Cadastro e na visão em lista da Prospecção. */
export function PartyTable({
  rows,
  selectedId,
  onOpen,
  emptyMessage,
}: {
  rows: PartyItem[];
  selectedId: string | null;
  onOpen: (id: string) => void;
  emptyMessage: string;
}) {
  return (
    <DataTable
      caption="Relações com investidores e parceiros"
      columns={COLUMNS}
      rows={rows}
      getRowKey={(p) => p.id}
      selectedKey={selectedId ?? undefined}
      onRowClick={(p) => onOpen(p.id)}
      emptyMessage={emptyMessage}
      maxHeight={640}
    />
  );
}
