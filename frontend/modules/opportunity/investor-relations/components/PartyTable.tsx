'use client';

import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { formatDate } from '@/shared/utils/format';

import type { PartyItem } from '../schemas/relation.schemas';
import { REGISTRY_LABEL, SITUATION_TONE, STATUS_LABEL, STATUS_TONE } from '../utils/relationView';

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

const name: DataTableColumn<PartyItem> = {
  key: 'nome',
  header: 'Nome',
  render: (p) => <span className="text-body-md">{p.nome}</span>,
};
const institutions: DataTableColumn<PartyItem> = {
  key: 'instituicoes',
  header: 'Instituições',
  render: (p) => tags(p.instituicoes),
};
const playerType: DataTableColumn<PartyItem> = {
  key: 'tipo',
  header: 'Tipo de player',
  render: (p) => p.tipo_player_nome,
};
const areas: DataTableColumn<PartyItem> = {
  key: 'areas',
  header: 'Área de atuação',
  render: (p) => tags(p.areas),
};
const classification: DataTableColumn<PartyItem> = {
  key: 'classificacao',
  header: 'Classificação',
  render: (p) => p.classificacao_nome,
};
const owner: DataTableColumn<PartyItem> = {
  key: 'responsavel',
  header: 'Responsável',
  render: (p) => p.responsavel?.nome ?? null,
};
const contacts: DataTableColumn<PartyItem> = {
  key: 'contatos',
  header: 'Contatos',
  numeric: true,
  render: (p) => String(p.contatos),
};
const lastInteraction: DataTableColumn<PartyItem> = {
  key: 'ultima',
  header: 'Última interação',
  numeric: true,
  render: (p) => (p.ultima_interacao ? formatDate(p.ultima_interacao.slice(0, 10)) : null),
};

/** O funil: a etapa, o status e, para quem fechou, o cadastro em que a relação entrou. */
const FUNNEL_COLUMNS: DataTableColumn<PartyItem>[] = [
  name,
  institutions,
  playerType,
  areas,
  classification,
  { key: 'etapa', header: 'Etapa', render: (p) => p.etapa_nome },
  contacts,
  lastInteraction,
  {
    key: 'status',
    header: 'Status',
    render: (p) =>
      p.status ? <Pill tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Pill> : null,
  },
  {
    key: 'cadastro',
    header: 'Cadastro',
    render: (p) => (p.cadastro ? REGISTRY_LABEL[p.cadastro] : null),
  },
];

const registered: DataTableColumn<PartyItem>[] = [
  {
    key: 'desde',
    header: 'No cadastro desde',
    numeric: true,
    render: (p) => (p.no_cadastro_desde ? formatDate(p.no_cadastro_desde.slice(0, 10)) : null),
  },
  {
    key: 'situacao',
    header: 'Situação',
    render: (p) =>
      p.situacao ? <Pill tone={SITUATION_TONE[p.situacao]}>{p.situacao_nome}</Pill> : null,
  },
];

/** Parceiros têm tipo (distribuidor, prestador, originador); Investidores são todos o mesmo tipo. */
const COLUMNS = {
  funil: FUNNEL_COLUMNS,
  parceiros: [
    name,
    playerType,
    institutions,
    areas,
    classification,
    owner,
    contacts,
    lastInteraction,
    ...registered,
  ],
  investidores: [
    name,
    institutions,
    areas,
    classification,
    owner,
    contacts,
    lastInteraction,
    ...registered,
  ],
};

const CAPTION = {
  funil: 'Prospecção de investidores e parceiros',
  parceiros: 'Cadastro de parceiros',
  investidores: 'Cadastro de investidores',
};

/** A lista-grade das relações: a do funil (visão em lista) e a de cada cadastro. */
export function PartyTable({
  kind,
  rows,
  selectedId,
  onOpen,
  emptyMessage,
}: {
  kind: keyof typeof COLUMNS;
  rows: PartyItem[];
  selectedId: string | null;
  onOpen: (id: string) => void;
  emptyMessage: string;
}) {
  return (
    <DataTable
      caption={CAPTION[kind]}
      columns={COLUMNS[kind]}
      rows={rows}
      getRowKey={(p) => p.id}
      selectedKey={selectedId ?? undefined}
      onRowClick={(p) => onOpen(p.id)}
      emptyMessage={emptyMessage}
      maxHeight={640}
    />
  );
}
