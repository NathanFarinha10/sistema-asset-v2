/**
 * Formatação de números para a tela, em pt-BR. Vazio é "—", nunca zero (DESIGN.md › Tabela).
 * Retorno negativo leva o sinal; a cor não muda.
 */
export const EMPTY_VALUE = '—';

type Maybe = number | null | undefined;

const isMissing = (value: Maybe): value is null | undefined =>
  value === null || value === undefined || Number.isNaN(value);

export function formatNumber(value: Maybe, fractionDigits = 0): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function formatCurrency(value: Maybe): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Valor grande em milhões, como nos números-chave: "R$ 467,8 mi". */
export function formatMillions(value: Maybe): string {
  if (isMissing(value)) return EMPTY_VALUE;
  return `R$ ${formatNumber(value / 1_000_000, 1)} mi`;
}

/** Percentual a partir da fração (0,0123 → "1,23%"); `signed` mostra "+" nos positivos. */
export function formatPercent(value: Maybe, fractionDigits = 2, signed = false): string {
  if (isMissing(value)) return EMPTY_VALUE;
  const text = `${formatNumber(value * 100, fractionDigits)}%`;
  return signed && value > 0 ? `+${text}` : text;
}

/** Data ISO (AAAA-MM-DD) para DD/MM/AAAA, sem passar por fuso horário. */
export function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return EMPTY_VALUE;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return EMPTY_VALUE;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/** CNPJ de 14 dígitos com máscara (41.778.415/0001-78); o resto volta como veio. */
export function formatCnpj(cnpj: string | null | undefined): string | null {
  if (!cnpj) return null;
  if (!/^\d{14}$/.test(cnpj)) return cnpj;
  return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}
