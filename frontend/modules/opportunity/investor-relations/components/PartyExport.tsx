'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { downloadCsv, toCsv } from '@/shared/lib/exportCsv';
import { downloadXlsx, fileName, xlsxSheet } from '@/shared/lib/exportXlsx';

import type { PartyItem } from '../schemas/relation.schemas';
import { PARTY_CSV_COLUMNS, PARTY_XLSX_COLUMNS } from '../utils/relationView';

/**
 * Exporta a lista que está na tela (com os filtros aplicados) em CSV ou Excel. O que se baixa é o
 * que se vê: nenhum cálculo novo.
 */
export function PartyExport({ rows, name }: { rows: PartyItem[]; name: string }) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const today = new Date().toISOString().slice(0, 10);
  const csv = () =>
    downloadCsv(
      `${fileName(name, today).replace(/\.xlsx$/, '')}.csv`,
      toCsv(PARTY_CSV_COLUMNS, rows)
    );
  const excel = async () => {
    setState({ busy: true, error: null });
    try {
      await downloadXlsx(fileName(name, today), [
        xlsxSheet({ name, columns: PARTY_XLSX_COLUMNS, rows }),
      ]);
      setState({ busy: false, error: null });
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'A planilha não foi gerada.',
      });
    }
  };
  return (
    <div className="flex items-center gap-2">
      <Button variant="secondary" onClick={csv} disabled={rows.length === 0}>
        CSV
      </Button>
      <Button
        variant="secondary"
        onClick={() => void excel()}
        disabled={rows.length === 0 || state.busy}
      >
        {state.busy ? 'Gerando…' : 'Excel'}
      </Button>
      {state.error ? (
        <span role="alert" className="text-caption text-destructive">
          {state.error}
        </span>
      ) : null}
    </div>
  );
}
