import type { AnbimaHeader, AnbimaProvision, NormalizedLine } from '../../types/anbima.types';

/**
 * As cinco conferências do arquivo consigo mesmo (pacote, regras 8 a 13; §13).
 *
 * Três reprovam a conciliação; duas são aviso, porque os códigos de provisão variam por
 * administrador. O arquivo que não concilia **entra marcado**: recusá-lo apagaria o dia de
 * que o analista precisa para investigar (regra 13).
 */

export const CHECK_IDS = [
  'pl_cota',
  'pl_ativos',
  'ativos_linhas',
  'receber_provisoes',
  'pagar_provisoes',
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

export interface PositionCheck {
  id: CheckId;
  label: string;
  expected: number;
  actual: number;
  diff: number;
  ok: boolean;
  severity: 'erro' | 'aviso';
}

export interface PositionReconciliation {
  /** Nenhuma conferência de erro falhou. */
  reconciled: boolean;
  checks: PositionCheck[];
}

/** Tolerância: R$ 1,00 ou 0,05% do valor esperado, o maior (§13). */
export function tolerance(expected: number): number {
  return Math.max(1, Math.abs(expected) * 0.0005);
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function makeCheck(
  id: CheckId,
  label: string,
  expected: number,
  actual: number,
  severity: 'erro' | 'aviso' = 'erro',
): PositionCheck {
  const diff = actual - expected;
  return {
    id,
    label,
    // Valores em reais: guardados a centavos (a soma em ponto flutuante deixa resíduo).
    expected: round2(expected),
    actual: round2(actual),
    diff: round2(diff),
    ok: Math.abs(diff) <= tolerance(expected),
    severity,
  };
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

export function reconcilePosition(
  header: AnbimaHeader,
  lines: NormalizedLine[],
  provisions: AnbimaProvision[],
): PositionReconciliation {
  const receivable = header.valorreceber ?? 0;
  const payable = header.valorpagar ?? 0;
  // Cotas em trânsito: a emitir soma ao PL, a resgatar subtrai. Sem elas, 36 dias do
  // Xeque-Mate que fecham passariam por divergentes (regra 8).
  const toIssue = header.vlcotasemitir ?? 0;
  const toRedeem = header.vlcotasresgatar ?? 0;

  const credits = provisions.filter((p) => p.credeb === 'C').map((p) => p.valor ?? 0);
  const debits = provisions.filter((p) => p.credeb === 'D').map((p) => p.valor ?? 0);

  const checks = [
    makeCheck(
      'pl_cota',
      'PL × cota × quantidade',
      header.patliq,
      header.valorcota * header.quantidade,
    ),
    makeCheck(
      'pl_ativos',
      'PL × ativos + a receber − a pagar ± cotas em trânsito',
      header.patliq,
      header.valorativos + receivable - payable + toIssue - toRedeem,
    ),
    makeCheck(
      'ativos_linhas',
      'Ativos × soma das linhas',
      header.valorativos,
      sum(lines.map((line) => line.marketValue)),
    ),
    makeCheck('receber_provisoes', 'A receber × provisões (C)', receivable, sum(credits), 'aviso'),
    makeCheck('pagar_provisoes', 'A pagar × provisões (D)', payable, sum(debits), 'aviso'),
  ];

  return {
    reconciled: checks.every((check) => check.ok || check.severity === 'aviso'),
    checks,
  };
}
