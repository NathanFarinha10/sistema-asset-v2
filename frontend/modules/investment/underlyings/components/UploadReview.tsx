'use client';

import { Select } from '@/shared/components/ui/Field';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { UploadAnalysis } from '../schemas/upload.schemas';
import { blockerOf, reportOf } from '../utils/uploadView';

const NONE = '';
const SHOWN_FINDINGS = 8;

interface UploadReviewProps {
  analysis: UploadAnalysis;
  /** O campo → a coluna escolhida; uma coluna só alimenta um campo. */
  onMap: (field: string, column: string) => void;
  busy: boolean;
}

/**
 * Conferir antes de gravar: as colunas de cada campo (a sugestão pode ser trocada), o que o arquivo
 * faria no que o sistema já sabe e os achados. O que não fecha aparece aqui, não vira dado errado em
 * silêncio.
 */
export function UploadReview({ analysis, onMap, busy }: UploadReviewProps) {
  const report = reportOf(analysis);
  const blocker = blockerOf(analysis);
  const used = new Set(Object.values(analysis.mapeamento));
  const origin = {
    confirmado: 'confirmado por você',
    lembrado: 'lembrado do último envio com estas colunas',
    sugerido: 'sugerido pelos nomes das colunas',
  }[analysis.origem_do_mapeamento];

  return (
    <div className="flex flex-col gap-5">
      <p className="tnum break-all text-caption text-ink-secondary">
        {analysis.arquivo.nome} · {formatNumber(analysis.colunas.length)} colunas
      </p>

      {blocker ? (
        <p role="alert" className="text-body-md text-destructive">
          {blocker}
        </p>
      ) : null}

      {analysis.campos.length > 0 ? (
        <section className="flex flex-col gap-3" aria-label="Colunas do arquivo">
          <h3 className="text-heading-md text-ink-heading">Colunas</h3>
          <p className="text-caption text-ink-secondary">Mapeamento {origin}.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {analysis.campos.map((field) => (
              <Select
                key={field.campo}
                aria-label={`${field.rotulo}${field.obrigatorio ? ' (obrigatório)' : ''}`}
                value={analysis.mapeamento[field.campo] ?? NONE}
                disabled={busy}
                onChange={(event) => onMap(field.campo, event.target.value)}
              >
                <option value={NONE}>
                  {field.rotulo}
                  {field.obrigatorio ? ' *' : ''}: não informar
                </option>
                {analysis.colunas.map((column) => (
                  <option
                    key={column}
                    value={column}
                    disabled={used.has(column) && analysis.mapeamento[field.campo] !== column}
                  >
                    {field.rotulo}: {column}
                  </option>
                ))}
              </Select>
            ))}
          </div>
        </section>
      ) : null}

      {report ? (
        <section className="flex flex-col gap-3" aria-label="O que o arquivo muda">
          <h3 className="text-heading-md text-ink-heading">O que o arquivo muda</h3>
          {report.dataBase ? (
            <p className="tnum text-caption text-ink-secondary">
              Data-base {formatDate(report.dataBase)}
            </p>
          ) : null}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-body-md">
            {report.totals.map((total) => (
              <div key={total.key} className="flex justify-between gap-2">
                <dt className="text-ink-secondary">{total.label}</dt>
                <dd className="tnum font-medium text-ink">{formatNumber(total.value)}</dd>
              </div>
            ))}
          </dl>
          {report.findings.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-body-md text-primary">
                {formatNumber(report.findings.length)} achados
              </summary>
              <ul className="mt-2 flex flex-col gap-1 text-caption text-ink-secondary">
                {report.findings.slice(0, SHOWN_FINDINGS).map((finding, index) => (
                  <li key={`${finding.code}-${finding.line}-${index}`}>
                    {finding.line === null ? '' : `Linha ${finding.line}: `}
                    {finding.message}
                  </li>
                ))}
                {report.findings.length > SHOWN_FINDINGS ? (
                  <li>
                    … e mais {formatNumber(report.findings.length - SHOWN_FINDINGS)}. Todos ficam
                    guardados no lote.
                  </li>
                ) : null}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
