import { EMPTY_VALUE, formatCurrency, formatNumber } from '@/shared/utils/format';

import type { LiquiditySnapshot } from '../schemas/risk.schemas';

/** A página irmã onde o fundo aparece com a curva de liquidez; só um endereço, nunca um import. */
export const LIQUIDITY_ROUTE = '/operacao/controle/liquidez';

/** Números */

const MINUS = '−';

function signOf(value: number): string {
  if (value > 0) return '+';
  if (value < 0) return MINUS;
  return '';
}

const isMissing = (value: number | null | undefined): value is null | undefined =>
  value === null || value === undefined || Number.isNaN(value);

/** Percentual que a API já manda em % (0,16 = 0,16%), com 1 casa por padrão: "20,0%". */
export function formatPct(value: number | null | undefined, digits = 1): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `${formatNumber(value, digits)}%`;
}

/** Percentual com sinal explícito: perda leva "−", ganho leva "+". A cor não muda. */
export function signedPct(value: number | null | undefined, digits = 1): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `${signOf(value)}${formatNumber(Math.abs(value), digits)}%`;
}

/** Moeda com sinal explícito: "−R$ 5.200.000,00" para perda. */
export function signedCurrency(value: number | null | undefined): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `${signOf(value)}${formatCurrency(Math.abs(value))}`;
}

/** Número puro (HHI com 3 casas, emissores efetivos com 1). */
export function formatIndex(value: number | null | undefined, digits = 3): string {
  return formatNumber(value, digits);
}

/** A largura da barra em %: entre 0 e 100, nunca negativa nem acima da caixa. */
export function barWidth(pct: number | null | undefined): number {
  if (isMissing(pct)) return 0;
  return Math.min(100, Math.max(0, pct));
}

/** O que a pessoa lê da cobertura de liquidez de um fundo. */
export type ChipTone = 'neutral' | 'alert' | 'soft' | 'muted';

export interface Chip {
  tone: ChipTone;
  label: string;
}

/** Cobertura de liquidez vinda do resumo; falta de avaliação não vira número. */
export function liquidityChip(snapshot: LiquiditySnapshot | null | undefined): Chip {
  if (!snapshot) return { tone: 'muted', label: 'sem avaliação de liquidez' };
  if (snapshot.sob_pressao) return { tone: 'alert', label: 'sob pressão' };
  switch (snapshot.cobertura) {
    case 'avaliada':
      return { tone: 'neutral', label: 'cobertura avaliada' };
    case 'nao_se_aplica':
      return { tone: 'muted', label: 'fundo fechado' };
    case 'nao_avaliada':
      return { tone: 'soft', label: 'cadastro incompleto' };
    default:
      return { tone: 'muted', label: snapshot.cobertura };
  }
}

/** Frase do resultado de "Avaliar agora". */
export function runSummary(result: {
  avaliados: number;
  sem_carteira: number;
  cenarios: number;
}): string {
  const base = `${result.avaliados} fundos avaliados, ${result.cenarios} cenários usados.`;
  return result.sem_carteira > 0 ? `${base} ${result.sem_carteira} sem carteira.` : base;
}

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
};

/** A fonte da carteira lida, como a pessoa a lê. */
export function portfolioSourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}
