'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { StatusSeal, type DataStatus } from '@/shared/components/ui/StatusSeal';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { BaseRow, ComplianceOverview } from '../schemas/compliance.schemas';
import { baseLabel, ruleChipText, ruleTone, sortBases, sortRules } from '../utils/compliance';

import { BaseDetail } from './BaseDetail';
import { ToneBadge } from './ToneBadge';

export interface BasesPaneProps {
  overview: ComplianceOverview;
  seal: DataStatus;
  selectedId: string;
  go: (change: Record<string, string | null>) => void;
}

function BaseCell({ row }: { row: BaseRow }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {baseLabel(row.fundo, row.classe)}
      {row.classe_id === null ? <Pill>fundo inteiro</Pill> : null}
    </span>
  );
}

function RuleChips({ row }: { row: BaseRow }) {
  if (!row.ultima_execucao) return <span className="text-ink-mute">ainda não avaliada</span>;
  const rules = sortRules(row.ultima_execucao.resultado.regras);
  if (rules.length === 0) return <span className="text-ink-mute">nenhuma regra se aplica</span>;
  return (
    <span className="flex flex-wrap gap-1 py-1">
      {rules.map((rule) => (
        <ToneBadge
          key={rule.regra_id}
          tone={ruleTone(rule.situacao, rule.severidade)}
          title={rule.nome}
        >
          {ruleChipText(rule)}
          {rule.situacao === 'rompida' && rule.severidade === 'bloqueante' ? ' · bloqueante' : ''}
        </ToneBadge>
      ))}
    </span>
  );
}

/** Uma linha por base (classe ou fundo inteiro), com as regras da última execução. */
export function BasesPane({ overview, seal, selectedId, go }: BasesPaneProps) {
  const rows = sortBases(overview.linhas);
  const selected = rows.find((row) => row.base_id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <DataTable<BaseRow>
        caption="Bases avaliadas e as regras da última execução"
        rows={rows}
        getRowKey={(row) => row.base_id}
        selectedKey={selectedId}
        onRowClick={(row) => go({ base: row.base_id === selectedId ? null : row.base_id })}
        emptyMessage="Nenhuma base cadastrada."
        columns={[
          { key: 'base', header: 'Fundo › classe', render: (row) => <BaseCell row={row} /> },
          {
            key: 'perfil',
            header: 'Perfil',
            render: (row) => (
              <span className="flex flex-wrap items-center gap-2">
                {row.perfil_nome}
                {row.perfil_sugerido ? (
                  <span className="text-caption text-ink-mute">sugerido</span>
                ) : null}
              </span>
            ),
          },
          {
            key: 'carteira',
            header: 'Carteira de',
            numeric: true,
            render: (row) => formatDate(row.ultima_execucao?.data_da_carteira),
          },
          {
            key: 'pl',
            header: 'PL',
            numeric: true,
            render: (row) => {
              const pl = row.ultima_execucao?.pl;
              if (pl === null || pl === undefined) return null;
              return (
                <span className="inline-flex items-center gap-2">
                  {formatCurrency(pl)}
                  <StatusSeal status={seal} compact />
                </span>
              );
            },
          },
          { key: 'regras', header: 'Regras', render: (row) => <RuleChips row={row} /> },
          {
            key: 'fora',
            header: 'Fora desde',
            numeric: true,
            render: (row) => formatDate(row.fora_desde),
          },
        ]}
      />
      {selected ? (
        <BaseDetail
          key={selected.base_id}
          row={selected}
          seal={seal}
          onClose={() => go({ base: null })}
        />
      ) : (
        <p className="text-caption text-ink-mute">
          Clique numa base para ver as regras, a composição e as carteiras lidas.
        </p>
      )}
    </div>
  );
}
