'use client';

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
  const { resumo, empreendimentos } = remote.data;

  if (resumo.imoveis === 0) {
    return (
      <EmptyState title="Nenhum imóvel no cadastro">
        Os imóveis entram pela carteira e pelo Cadastro › Ativos.
      </EmptyState>
    );
  }

  const state = (key: string) => resumo.por_estado[key] ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          { label: 'Imóveis', value: formatNumber(resumo.imoveis) },
          { label: 'Disponíveis', value: formatNumber(state('disponivel')) },
          { label: 'Em negociação', value: formatNumber(state('em_negociacao')) },
          { label: 'Alugados', value: formatNumber(state('alugado')) },
        ]}
      />
      <FiguresBand
        figures={[
          { label: 'Valor na carteira', value: formatCurrency(resumo.valor) },
          { label: 'Propostas em curso', value: formatNumber(resumo.propostas_abertas) },
          { label: 'Bloqueados', value: formatNumber(state('bloqueado')) },
          { label: 'Vendidos', value: formatNumber(state('vendido')) },
        ]}
      />
      <FiguresBand
        figures={[
          { label: 'Carrego mensal', value: formatCurrency(resumo.carrego_mensal) },
          { label: 'Débitos em aberto', value: formatCurrency(resumo.debitos_em_aberto) },
          { label: 'Lucro projetado', value: formatCurrency(resumo.lucro_projetado) },
          { label: 'Sem preço informado', value: formatNumber(resumo.imoveis_sem_preco) },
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
    </div>
  );
}
