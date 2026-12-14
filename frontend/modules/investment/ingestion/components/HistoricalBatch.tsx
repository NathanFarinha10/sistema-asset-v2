'use client';

import { useRef, useState, type FormEvent } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FilePicker } from '@/shared/components/ui/FilePicker';
import { PanelSection } from '@/shared/components/ui/FactList';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import {
  uploadHistoricalXml,
  type DailyHistoricalResult,
} from '../services/dailyPortfolio.service';

interface BatchRow {
  id: string;
  arquivo: string;
  data: string | null;
  situacao: DailyHistoricalResult['situacao'];
  mensagem: string;
  pl: number | null;
  cota: number | null;
  fecha: boolean;
}

const SITUATIONS: Record<BatchRow['situacao'], string> = {
  publicada: 'Publicada',
  ignorada: 'Ignorada',
  recusada: 'Recusada',
};

/**
 * Subir Lote Histórico: muitos XMLs de uma vez, publicados como o administrador os traz. Não há
 * ajuste nem leitura de movimentações (são carteiras antigas, em grande número): vale o XML. Os arquivos
 * vão um a um, para o resultado de cada um aparecer na hora e uma falha não derrubar o resto.
 */
export function HistoricalBatch({
  classe,
  onFinished,
}: {
  classe: string;
  onFinished: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<BatchRow[]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const stop = useRef(false);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length) return;
    stop.current = false;
    setRunning(true);
    setRows([]);
    setDone(0);
    for (const file of files) {
      if (stop.current) break;
      let added: BatchRow[];
      try {
        const result = await uploadHistoricalXml(classe, file);
        added = result.resultados.map((item, index) => ({
          id: `${file.name}|${index}`,
          arquivo: file.name,
          ...item,
        }));
      } catch (failure) {
        added = [
          {
            id: file.name,
            arquivo: file.name,
            data: null,
            situacao: 'recusada',
            mensagem:
              failure instanceof Error ? failure.message : 'Não foi possível ler o arquivo.',
            pl: null,
            cota: null,
            fecha: false,
          },
        ];
      }
      setRows((current) => [...current, ...added]);
      setDone((current) => current + 1);
    }
    setRunning(false);
    onFinished();
  }

  const count = (situation: BatchRow['situacao']) =>
    rows.filter((row) => row.situacao === situation).length;
  const unbalanced = rows.filter((row) => row.situacao === 'publicada' && !row.fecha).length;
  return (
    <PanelSection title="Subir Lote Histórico">
      <form onSubmit={(event) => void run(event)} className="flex flex-col items-start gap-3">
        <FilePicker
          label="Arquivos XML"
          hint="ANBIMA 4.01 · até 25 MB cada"
          name="arquivos"
          multiple
          accept=".xml,application/xml,text/xml"
          required
          disabled={running}
          buttonLabel="Escolher Arquivos"
          onChange={(chosen) => {
            setFiles([...chosen].sort((a, b) => a.name.localeCompare(b.name)));
            setRows([]);
            setDone(0);
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary" disabled={running || !files.length}>
            {running ? 'Publicando…' : `Publicar ${formatNumber(files.length)} arquivo(s)`}
          </Button>
          {running ? (
            <Button variant="ghost" onClick={() => (stop.current = true)}>
              Parar depois deste arquivo
            </Button>
          ) : null}
          {files.length ? (
            <span role="status" className="tnum text-body-md text-ink-secondary">
              {formatNumber(done)} de {formatNumber(files.length)} arquivo(s) processado(s)
            </span>
          ) : null}
        </div>
      </form>
      {rows.length ? (
        <>
          <p role="status" className="tnum text-body-md">
            {formatNumber(count('publicada'))} publicada(s) · {formatNumber(count('ignorada'))}{' '}
            ignorada(s) · {formatNumber(count('recusada'))} recusada(s)
          </p>
          {unbalanced ? (
            <p role="status" className="tnum text-body-md text-overdue">
              {formatNumber(unbalanced)} carteira(s) publicada(s) sem fechar: abra o dia no
              Histórico de Carteiras para ajustar.
            </p>
          ) : null}
          <DataTable
            caption="Resultado do lote histórico"
            rows={rows}
            getRowKey={(row) => row.id}
            density="dense"
            maxHeight={420}
            columns={[
              { key: 'arquivo', header: 'Arquivo', render: (row) => row.arquivo },
              { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
              {
                key: 'situacao',
                header: 'Situação',
                render: (row) => (
                  <span
                    className={
                      row.situacao === 'recusada' || (row.situacao === 'publicada' && !row.fecha)
                        ? 'text-overdue'
                        : undefined
                    }
                  >
                    {row.situacao === 'publicada' && !row.fecha
                      ? 'Publicada · não fecha'
                      : SITUATIONS[row.situacao]}
                  </span>
                ),
              },
              { key: 'pl', header: 'PL', numeric: true, render: (row) => formatCurrency(row.pl) },
              {
                key: 'cota',
                header: 'Cota',
                numeric: true,
                render: (row) => formatNumber(row.cota, 8),
              },
              { key: 'mensagem', header: 'Detalhe', width: '24rem', render: (row) => row.mensagem },
            ]}
          />
        </>
      ) : null}
    </PanelSection>
  );
}
