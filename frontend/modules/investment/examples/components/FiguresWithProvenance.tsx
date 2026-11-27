'use client';

import { useState } from 'react';

import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { ProvenanceDrawer } from '@/shared/components/ui/ProvenanceDrawer';

/** Números-chave em que o selo de estado abre "de onde vem este número". */
export function FiguresWithProvenance({ figures, owner }: { figures: Figure[]; owner: string }) {
  const [selected, setSelected] = useState<Figure | null>(null);

  return (
    <>
      <FiguresBand figures={figures} onFigureStatusClick={setSelected} />
      {selected?.status ? (
        <ProvenanceDrawer
          open
          onClose={() => setSelected(null)}
          figureLabel={`${selected.label} · ${owner}`}
          value={selected.value}
          status={selected.status}
          entries={[
            { label: 'Fonte', value: 'Dado de exemplo do rascunho' },
            { label: 'Arquivo', value: '—' },
            { label: 'Recebido em', value: '—' },
            {
              label: 'Regra ou cálculo',
              value: 'Ainda não existe: entra com a métrica no catálogo',
            },
            { label: 'Corrigido por', value: '—' },
          ]}
          pendingLink={
            selected.status === 'break'
              ? 'Quebra aberta (exemplo). A pendência abriria como tarefa em Atividades › Filas por área.'
              : undefined
          }
        />
      ) : null}
    </>
  );
}
