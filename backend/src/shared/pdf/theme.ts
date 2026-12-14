/**
 * O tema do documento em PDF: os mesmos tokens do `docs/design/DESIGN.md`, em valores que o PDF
 * entende (hexadecimal e pontos). É o único lugar do backend com cor: o relatório pede um tom
 * (`Tone`) e nunca uma cor literal.
 */

export const COLORS = {
  primary: '#1b365d',
  primaryDark: '#142844',
  primarySubdued: '#dce4ee',
  gold: '#ce8b42',
  goldInk: '#9a6328',
  goldSubdued: '#f7efe2',
  sunset: '#f2cc9b',
  ink: '#282b30',
  inkSecondary: '#3d4450',
  inkMute: '#5b6271',
  canvas: '#ffffff',
  canvasSoft: '#f4f6f9',
  hairline: '#e3e4e7',
  success: '#2e7d5b',
  successSubdued: '#e3f0ea',
  overdue: '#c26a5f',
  overdueSubdued: '#f6e6e3',
  negative: '#b43a2f',
} as const;

/** O tom de um número ou de um aviso: positivo, negativo, atenção (terracota) ou neutro. */
export type Tone = 'positive' | 'negative' | 'warning' | 'neutral';

export const TONE_COLORS: Record<Tone, string> = {
  positive: COLORS.success,
  negative: COLORS.negative,
  warning: COLORS.overdue,
  neutral: COLORS.ink,
};

export const TONE_BACKGROUNDS: Record<Tone, string> = {
  positive: COLORS.successSubdued,
  negative: COLORS.overdueSubdued,
  warning: COLORS.overdueSubdued,
  neutral: COLORS.canvasSoft,
};

/** O estado do dado (selo): de onde o número vem. */
export type Seal = 'oficial' | 'gerencial' | 'estimado' | 'manual';

export const SEALS: Record<Seal, { label: string; ink: string; background: string }> = {
  oficial: { label: 'Oficial', ink: COLORS.success, background: COLORS.successSubdued },
  gerencial: { label: 'Gerencial', ink: COLORS.primary, background: COLORS.primarySubdued },
  estimado: { label: 'Estimado', ink: COLORS.goldInk, background: COLORS.goldSubdued },
  manual: { label: 'Manual', ink: COLORS.inkMute, background: COLORS.canvasSoft },
};

/** A4, em pontos. */
export const PAGE = {
  width: 595.28,
  height: 841.89,
  marginX: 48,
  /** Abaixo da faixa azul do topo. */
  marginTop: 62,
  marginBottom: 56,
  bandHeight: 30,
} as const;

/** Os nomes das famílias registradas no documento. */
export const FONT = {
  light: 'Manrope-300',
  regular: 'Manrope-400',
  medium: 'Manrope-500',
  semibold: 'Manrope-600',
  bold: 'Manrope-700',
  document: 'Lora-400',
} as const;

/** A escala tipográfica, em pontos (o `DESIGN.md` está em px; 1 px = 0,75 pt). */
export const TYPE = {
  documentTitle: 34,
  coverSubtitle: 17,
  section: 12.5,
  body: 9,
  table: 8,
  tableHead: 7,
  figure: 17,
  caption: 7.5,
  microCap: 7,
} as const;
