/**
 * A ordem das cores das séries é fixa (DESIGN.md › Gráficos): azul institucional, dourado, sucesso,
 * Investment, Wealth, sunset, terracota e cinza. Passando de oito séries, repete-se o cinza.
 */
export type ChartTone =
  'primary' | 'gold' | 'success' | 'investment' | 'wealth' | 'sunset' | 'overdue' | 'neutral';

export const CHART_TONES: ChartTone[] = [
  'primary',
  'gold',
  'success',
  'investment',
  'wealth',
  'sunset',
  'overdue',
  'neutral',
];

export const CHART_COLORS: Record<ChartTone, string> = {
  primary: 'var(--color-primary)',
  gold: 'var(--color-gold)',
  success: 'var(--color-success)',
  investment: 'var(--color-investment)',
  wealth: 'var(--color-wealth)',
  sunset: 'var(--color-sunset)',
  overdue: 'var(--color-overdue)',
  neutral: 'var(--color-chart-neutral)',
};

/** O tom da série na posição `index`, na ordem fixa. */
export const toneAt = (index: number): ChartTone =>
  CHART_TONES[Math.min(index, CHART_TONES.length - 1)];
