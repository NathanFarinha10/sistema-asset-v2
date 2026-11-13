import Link from 'next/link';
import type { ReactNode } from 'react';

import { formatCurrency } from '@/shared/utils/format';

import type { Coverage } from '../schemas/liquidity.schemas';
import {
  coverageChip,
  formatPct,
  formatRatio,
  REGISTRATION_FUNDS_ROUTE,
  stepLabel,
} from '../utils/liquidity';

import { ToneBadge } from './ToneBadge';

export interface CoverageSectionProps {
  coverage: Coverage;
  /** O que falta no cadastro do fundo, como a API listou. */
  missing: string[];
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="micro-cap text-ink-mute">{term}</dt>
      <dd className="tnum text-body-md text-ink">{children}</dd>
    </div>
  );
}

/** A cobertura de resgate: o que o prazo do fundo exige contra o que se liquida a tempo. */
export function CoverageSection({ coverage, missing }: CoverageSectionProps) {
  const chip = coverageChip(coverage);
  const assessed = coverage.situacao === 'avaliada';
  return (
    <section aria-label="Cobertura de resgate" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-heading-md text-ink-heading">Cobertura de resgate</h4>
        <ToneBadge tone={chip.tone}>{chip.label}</ToneBadge>
      </div>

      {coverage.nota ? <p className="text-body-md text-ink-secondary">{coverage.nota}</p> : null}

      {assessed ? (
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Item term="Prazo de resgate">
            {coverage.prazo_dias === null || coverage.prazo_dias === undefined
              ? '—'
              : stepLabel(coverage.prazo_dias)}
          </Item>
          <Item term="Stress">
            {coverage.stress_pct === null || coverage.stress_pct === undefined
              ? '—'
              : `${formatPct(coverage.stress_pct)} = ${formatCurrency(coverage.stress_valor)}`}
          </Item>
          <Item term="Fila no prazo">{formatCurrency(coverage.fila_no_prazo)}</Item>
          <Item term="Exigido">{formatCurrency(coverage.exigido)}</Item>
          <Item term="Liquidável">{formatCurrency(coverage.liquidavel)}</Item>
          <Item term="Razão">{formatRatio(coverage.razao)}</Item>
        </dl>
      ) : null}

      {missing.length > 0 ? (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-md border border-overdue/40 bg-overdue-subdued p-3 text-body-md text-ink"
        >
          <p className="font-medium text-overdue">Falta no cadastro do fundo:</p>
          <ul className="list-disc pl-5">
            {missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>
            Preencha em{' '}
            <Link
              href={REGISTRATION_FUNDS_ROUTE}
              className="text-primary underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Cadastro › Fundos e classes
            </Link>
            .
          </p>
        </div>
      ) : null}
    </section>
  );
}
