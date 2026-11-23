'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatNumber } from '@/shared/utils/format';

import { getRealEstate } from '../services/realEstate.service';

const load = (key: string) => {
  const params = new URLSearchParams(key);
  params.delete('_v');
  return getRealEstate(params);
};

/** A leitura dos imóveis, que recarrega quando `version` muda (depois de uma edição). */
export function useRealEstate(version = 0) {
  const params = useSearchParams();
  const { referenceDate } = parseUrlContext(params);
  const query = new URLSearchParams();
  if (referenceDate) query.set('data', referenceDate);
  query.set('_v', String(version));
  return useRemote(query.toString(), load);
}

/**
 * Operação › Monitoramento › Imóveis: a visão geral. O valor e a situação vêm da carteira, e o
 * estado comercial, dos fatos registrados aqui (propostas, venda, bloqueio).
 */
export function RealEstateDashboard() {
  const remote = useRealEstate();

  if (remote?.status === 'loading') return <LoadingSkeleton variant="figures" rows={2} />;
  if (remote?.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  if (remote?.status !== 'ready') return null;
  const { resumo, empreendimentos, imoveis } = remote.data;

  if (resumo.imoveis === 0) {
    return (
      <EmptyState title="Nenhum imóvel no cadastro">
        Os imóveis entram pela carteira e pelo Cadastro › Instrumentos.
      </EmptyState>
    );
  }

  const state = (key: string) => resumo.por_estado[key] ?? 0;
  const outside = imoveis.filter((p) => p.estado === 'fora_da_carteira');

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          { label: 'Imóveis', value: formatNumber(resumo.imoveis) },
          { label: 'Em carteira, à venda', value: formatNumber(state('disponivel')) },
          { label: 'Em negociação', value: formatNumber(state('em_negociacao')) },
          { label: 'Vendidos', value: formatNumber(state('vendido')) },
        ]}
      />
      <FiguresBand
        figures={[
          { label: 'Valor na carteira', value: formatCurrency(resumo.valor) },
          { label: 'Propostas em curso', value: formatNumber(resumo.propostas_abertas) },
          { label: 'Bloqueados', value: formatNumber(state('bloqueado')) },
          { label: 'Fora da carteira', value: formatNumber(state('fora_da_carteira')) },
        ]}
      />

      <DataTable
        caption="Imóveis por empreendimento"
        rows={empreendimentos}
        getRowKey={(row) => row.empreendimento}
        columns={[
          { key: 'empreendimento', header: 'Empreendimento', render: (row) => row.empreendimento },
          {
            key: 'imoveis',
            header: 'Imóveis',
            numeric: true,
            render: (row) => formatNumber(row.imoveis),
          },
          {
            key: 'carteira',
            header: 'Na carteira',
            numeric: true,
            render: (row) => formatNumber(row.na_carteira),
          },
          {
            key: 'valor',
            header: 'Valor na carteira',
            numeric: true,
            render: (row) => formatCurrency(row.valor),
          },
        ]}
      />

      {outside.length > 0 || resumo.sem_matricula > 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4">
          <h3 className="text-heading-md text-ink-heading">A olhar</h3>
          <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
            {resumo.sem_matricula > 0 ? (
              <li>
                <span className="tnum font-medium text-ink">
                  {formatNumber(resumo.sem_matricula)}
                </span>{' '}
                imóveis sem matrícula no cadastro.
              </li>
            ) : null}
            {outside.length > 0 ? (
              <li>
                <span className="tnum font-medium text-ink">{formatNumber(outside.length)}</span>{' '}
                imóveis saíram da carteira sem venda registrada (último valor somando{' '}
                <span className="tnum">
                  {formatCurrency(outside.reduce((sum, p) => sum + (p.valor_atual ?? 0), 0))}
                </span>
                ).{' '}
                <Link
                  href="/operacao/imoveis/estoque"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  Ver no estoque
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
