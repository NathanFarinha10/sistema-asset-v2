'use client';

import { History } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Modal } from '@/shared/components/ui/Modal';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { DailyQueueClass } from '../services/dailyPortfolio.service';

const SITUATIONS: Record<DailyQueueClass['recentes'][number]['situacao'], string> = {
  publicada: 'Publicada',
  em_revisao: 'Em revisão',
};

/**
 * O histórico de carteiras da subclasse: o botão abre a lista (da mais nova para a mais antiga), e
 * escolher uma linha abre a carteira daquele dia. A lista não ocupa a tela de quem só vai subir
 * a carteira do dia.
 */
export function PortfolioHistory({
  classe,
  portfolios,
  onOpen,
}: {
  classe: string;
  portfolios: DailyQueueClass['recentes'];
  onOpen: (date: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        icon={<History aria-hidden="true" className="size-4" />}
        onClick={() => setOpen(true)}
      >
        Histórico de Carteiras
      </Button>
      <Modal
        title="Histórico de Carteiras"
        subtitle={`${formatNumber(portfolios.length)} carteira(s) desta subclasse`}
        open={open}
        onClose={() => setOpen(false)}
        className="max-w-xl"
      >
        <DataTable
          key={classe}
          caption="Carteiras da subclasse"
          rows={portfolios}
          getRowKey={(row) => row.data}
          density="dense"
          maxHeight={420}
          emptyMessage="Nenhuma carteira enviada para esta subclasse ainda."
          onRowClick={(row) => {
            setOpen(false);
            onOpen(row.data);
          }}
          columns={[
            {
              key: 'data',
              header: 'Data',
              numeric: true,
              render: (row) => formatDate(row.data),
            },
            { key: 'situacao', header: 'Situação', render: (row) => SITUATIONS[row.situacao] },
            {
              key: 'abrir',
              header: 'Ação',
              render: () => <span className="text-primary">Abrir</span>,
            },
          ]}
        />
      </Modal>
    </>
  );
}
