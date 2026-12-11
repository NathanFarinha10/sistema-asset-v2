'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable, type DataTableColumn } from '@/shared/components/ui/DataTable';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import { useLastReady } from '../hooks/useLastReady';
import type { ComplianceOverview, RuleRow } from '../schemas/compliance.schemas';
import { getRules } from '../services/compliance.service';
import { formatLimit, targetText } from '../utils/compliance';

import { EndRuleModal } from './EndRuleModal';
import { RuleModal } from './RuleModal';
import { ToneBadge } from './ToneBadge';

const loadRules = () => getRules();

export interface RulesPaneProps {
  overview: ComplianceOverview;
  /** As regras são só deste fundo. */
  fundId: string;
  canWrite: boolean;
  version: number;
  onChanged: () => void;
}

/** As regras de regulamento do fundo; as regras-modelo valem enquanto não houver uma delas. */
export function RulesPane({ overview, fundId, canWrite, version, onChanged }: RulesPaneProps) {
  const remote = useRemote(`rules#${version}`, loadRules);
  const catalog = useLastReady(remote);
  const [creating, setCreating] = useState(false);
  const [ending, setEnding] = useState<RuleRow | null>(null);

  if (!catalog && remote?.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!catalog) return <LoadingSkeleton variant="table" rows={6} />;

  const rules = catalog.regras.filter((row) => row.fundo_id === fundId);

  const columns: DataTableColumn<RuleRow>[] = [
    {
      key: 'classe',
      header: 'Classe',
      render: (row) => row.classe ?? <Pill>fundo inteiro</Pill>,
    },
    { key: 'nome', header: 'Regra', render: (row) => row.nome },
    { key: 'tipo', header: 'Tipo', render: (row) => row.tipo_nome },
    {
      key: 'alvo',
      header: 'Alvo',
      render: (row) => targetText(row.tipo, row.alvo, overview.segmentos),
    },
    {
      key: 'limite',
      header: 'Limite',
      numeric: true,
      render: (row) => formatLimit(row.direcao, row.limite),
    },
    {
      key: 'severidade',
      header: 'Severidade',
      render: (row) => (
        <ToneBadge tone={row.severidade === 'bloqueante' ? 'blocking' : 'alert'}>
          {row.severidade}
        </ToneBadge>
      ),
    },
    { key: 'fonte', header: 'Fonte', render: (row) => row.fonte_nome },
    { key: 'clausula', header: 'Cláusula', render: (row) => row.clausula },
    {
      key: 'vigencia',
      header: 'Vigência',
      numeric: true,
      render: (row) =>
        `${formatDate(row.vigencia_desde)} – ${row.vigencia_ate ? formatDate(row.vigencia_ate) : 'vigente'}`,
    },
    {
      key: 'por',
      header: 'Por',
      render: (row) => row.encerrada_por ?? row.criada_por,
    },
    ...(canWrite
      ? [
          {
            key: 'acao',
            header: 'Ação',
            render: (row: RuleRow) =>
              row.vigencia_ate === null ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Encerrar a regra ${row.nome}`}
                  onClick={() => setEnding(row)}
                >
                  Encerrar
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-3xl text-body-md text-ink-secondary">
          As regras-modelo (emissor até 20%, ativo até 20% e, no FIDC, ao menos 50% em crédito)
          valem enquanto o fundo não tiver uma regra do mesmo tipo e alvo. A origem delas está a
          confirmar, e os limites do regulamento do fundo ainda não foram cadastrados.
        </p>
        {canWrite ? (
          <Button variant="secondary" onClick={() => setCreating(true)}>
            Nova regra
          </Button>
        ) : null}
      </div>

      {rules.length === 0 ? (
        <EmptyState title="Nenhuma regra de regulamento cadastrada">
          Enquanto isso, valem só as regras-modelo, marcadas com origem a confirmar.
        </EmptyState>
      ) : (
        <DataTable<RuleRow>
          caption="Regras de enquadramento cadastradas do fundo"
          rows={rules}
          getRowKey={(row) => row.id}
          columns={columns}
        />
      )}

      {creating ? (
        <RuleModal
          overview={overview}
          funds={catalog.fundos}
          fundId={fundId}
          onClose={() => setCreating(false)}
          onDone={onChanged}
        />
      ) : null}
      {ending ? (
        <EndRuleModal rule={ending} onClose={() => setEnding(null)} onDone={onChanged} />
      ) : null}
    </div>
  );
}
