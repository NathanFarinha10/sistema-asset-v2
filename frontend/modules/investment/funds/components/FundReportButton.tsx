'use client';

import { FileText } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { saveBlob } from '@/shared/lib/saveBlob';

import { getFundReport } from '../services/funds.service';
import { fundReportFileName, fundReportQuery } from '../utils/fundReportFile';

export interface FundReportButtonProps {
  fundId: string;
  fundName: string;
  /** A subclasse da página: o relatório é de uma subclasse por vez. */
  classId: string | null;
  className: string | null;
  /** O contexto da URL (data-base e conhecimento), como a página o lê. */
  contextQuery: string;
  referenceDate: string | null;
}

/**
 * Baixa o relatório gerencial da subclasse em PDF. É ação secundária do cabeçalho: a primária de cada
 * página fica com o que a página faz (uma ação primária por tela).
 */
export function FundReportButton({
  fundId,
  fundName,
  classId,
  className,
  contextQuery,
  referenceDate,
}: FundReportButtonProps) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });

  const download = async () => {
    setState({ busy: true, error: null });
    try {
      const blob = await getFundReport(fundId, fundReportQuery(contextQuery, classId));
      saveBlob(blob, fundReportFileName(fundName, className, referenceDate));
      setState({ busy: false, error: null });
    } catch (error) {
      setState({
        busy: false,
        error: error instanceof Error ? error.message : 'Não foi possível gerar o relatório.',
      });
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        icon={<FileText size={16} aria-hidden="true" />}
        disabled={state.busy}
        onClick={() => void download()}
      >
        {state.busy ? 'Gerando…' : 'Relatório em PDF'}
      </Button>
      {state.error ? (
        <span role="alert" className="text-caption text-destructive">
          {state.error}
        </span>
      ) : null}
    </>
  );
}
