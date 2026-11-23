import { DataTable } from '@/shared/components/ui/DataTable';
import { formatCurrency } from '@/shared/utils/format';

import type { Check, Finding } from '../schemas/ingestion.schemas';
import { FINDING_LABELS, label } from '../types/ingestion.types';

const CHECK_LABELS: Record<string, string> = {
  pl_cota: 'Patrimônio pela cota × quantidade de cotas',
  pl_ativos: 'Patrimônio pelos ativos, obrigações e cotas em trânsito',
  ativos_linhas: 'Total de ativos pela soma das posições',
  receber_provisoes: 'Valores a receber pelas provisões de crédito',
  pagar_provisoes: 'Valores a pagar pelas provisões de débito',
};

/**
 * Os achados de um arquivo ou de uma carteira. Todo achado vira pendência do backoffice; o
 * que "bloqueia" impede publicar a carteira. Terracota, não vermelho: é dado a resolver, não
 * erro do sistema.
 */
export function FindingList({ findings, empty }: { findings: Finding[]; empty?: string }) {
  if (findings.length === 0) {
    return empty ? <p className="text-body-md text-ink-mute">{empty}</p> : null;
  }
  return (
    <ul className="flex flex-col gap-2" aria-label="Achados">
      {findings.map((finding, i) => (
        <li key={`${finding.caminho}|${finding.codigo}|${i}`} className="flex flex-col gap-0.5">
          <span className="flex flex-wrap items-baseline gap-2 text-body-md">
            <span
              className={
                finding.severidade === 'erro'
                  ? 'text-caption font-semibold text-overdue'
                  : 'text-caption text-ink-mute'
              }
            >
              {finding.severidade === 'erro' ? 'Bloqueia' : 'Aviso'}
            </span>
            <span className="text-ink">{label(FINDING_LABELS, finding.codigo)}</span>
          </span>
          <span className="text-body-md text-ink-secondary">{finding.mensagem}</span>
          <span className="tnum text-caption text-ink-mute">{finding.caminho}</span>
        </li>
      ))}
    </ul>
  );
}

/** As cinco conferências do arquivo consigo mesmo, como o leitor as gravou. */
export function CheckTable({ checks }: { checks: Check[] }) {
  return (
    <DataTable
      caption="Conferências do arquivo"
      rows={checks}
      getRowKey={(row) => row.id}
      density="dense"
      columns={[
        {
          key: 'rotulo',
          header: 'Verificação',
          render: (row) => CHECK_LABELS[row.id] ?? row.rotulo,
        },
        {
          key: 'esperado',
          header: 'No arquivo',
          numeric: true,
          render: (row) => formatCurrency(row.esperado),
        },
        {
          key: 'obtido',
          header: 'Recalculado',
          numeric: true,
          render: (row) => formatCurrency(row.obtido),
        },
        {
          key: 'diferenca',
          header: 'Diferença',
          numeric: true,
          render: (row) => formatCurrency(row.diferenca),
        },
        {
          key: 'fecha',
          header: 'Resultado',
          render: (row) =>
            row.fecha ? (
              <span className="text-success">Fecha</span>
            ) : row.severidade === 'erro' ? (
              <span className="text-overdue">Não fecha</span>
            ) : (
              <span className="text-ink-mute">Não fecha (aviso)</span>
            ),
        },
      ]}
    />
  );
}
