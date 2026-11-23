'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { PanelSection } from '@/shared/components/ui/FactList';
import { Modal } from '@/shared/components/ui/Modal';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { PositionDetail } from '../schemas/ingestion.schemas';
import { getPosition } from '../services/ingestion.service';
import { BLOCK_LABELS, label } from '../types/ingestion.types';

const loadPosition = (id: string) => getPosition(id);

function Lines({ position }: { position: PositionDetail }) {
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title={`Posições (${formatNumber(position.linhas.length)})`}>
        <DataTable
          caption="Linhas da carteira do administrador"
          rows={position.linhas}
          getRowKey={(row) => String(row.ordem)}
          density="dense"
          maxHeight={420}
          columns={[
            { key: 'ordem', header: '#', numeric: true, render: (row) => row.ordem },
            { key: 'bloco', header: 'Tipo', render: (row) => label(BLOCK_LABELS, row.bloco) },
            {
              key: 'papel',
              header: 'Ativo',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{row.descricao}</span>
                  {row.isin ? (
                    <span className="tnum text-caption text-ink-mute">{row.isin}</span>
                  ) : null}
                </span>
              ),
            },
            {
              key: 'quantidade',
              header: 'Quantidade',
              numeric: true,
              render: (row) => formatNumber(row.quantidade, 2),
            },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'face',
              header: 'Valor de face',
              numeric: true,
              render: (row) => (row.face === row.valor ? null : formatCurrency(row.face)),
            },
            {
              key: 'cadastro',
              header: 'Cadastro',
              render: (row) =>
                row.bloco === 'caixa' ? null : row.instrumento_id ? (
                  <span className="text-success">Identificado</span>
                ) : (
                  <span className="text-overdue">Sem cadastro</span>
                ),
            },
            {
              key: 'exposicao',
              header: 'Exposição',
              render: (row) =>
                row.exposicao === 'participacao_intra_fundo' ? (
                  <Pill tone="gold">intra-fundo</Pill>
                ) : null,
            },
          ]}
        />
      </PanelSection>
      <PanelSection title={`Provisões (${position.provisoes.length})`}>
        <DataTable
          caption="Provisões da carteira do administrador"
          rows={position.provisoes}
          getRowKey={(row) => String(row.ordem)}
          density="dense"
          maxHeight={240}
          emptyMessage="O arquivo não traz provisões."
          columns={[
            { key: 'codigo', header: 'Código', render: (row) => row.codigo },
            {
              key: 'sentido',
              header: 'Sentido',
              render: (row) =>
                row.sentido === 'C' ? 'A receber' : row.sentido === 'D' ? 'A pagar' : null,
            },
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            {
              key: 'valor',
              header: 'Valor',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
          ]}
        />
      </PanelSection>
    </div>
  );
}

/** As linhas e provisões de uma carteira do administrador. */
export function PositionLinesModal({ id, onClose }: { id: string | null; onClose: () => void }) {
  const remote = useRemote(id, loadPosition);
  if (!id || !remote) return null;
  const position = remote.status === 'ready' ? remote.data : null;
  return (
    <Modal
      open
      onClose={onClose}
      className="max-w-5xl"
      title={position?.nome_no_arquivo ?? 'Carteira do administrador'}
      subtitle={
        position
          ? `${formatCnpj(position.fundo_cnpj)} · ${formatDate(position.data)} · ${position.arquivo.nome}`
          : undefined
      }
    >
      {remote.status === 'loading' ? <LoadingSkeleton variant="table" rows={6} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {position ? <Lines position={position} /> : null}
    </Modal>
  );
}
