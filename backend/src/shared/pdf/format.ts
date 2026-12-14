/** Formatação de número, moeda, percentual e data para o documento (pt-BR). */

const EMPTY = '—';

const SPECIAL_SPACES = new RegExp('[\\u00a0\\u202f]', 'g');

const clean = (s: string) => s.replace(SPECIAL_SPACES, ' ');

const nf = (min: number, max: number) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });

const NUMBER_FORMATS = new Map<string, Intl.NumberFormat>();
const numberFormat = (min: number, max: number) => {
  const key = `${min}:${max}`;
  let f = NUMBER_FORMATS.get(key);
  if (!f) {
    f = nf(min, max);
    NUMBER_FORMATS.set(key, f);
  }
  return f;
};

const isNumber = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/** Um número com casas fixas; nulo vira o travessão. */
export function formatNumber(v: number | null | undefined, digits = 2): string {
  return isNumber(v) ? clean(numberFormat(digits, digits).format(v)) : EMPTY;
}

/** Reais, com o sinal antes do símbolo (−R$ 1,00). */
export function formatBRL(v: number | null | undefined): string {
  if (!isNumber(v)) return EMPTY;
  const abs = clean(numberFormat(2, 2).format(Math.abs(v)));
  return v < 0 ? `−R$ ${abs}` : `R$ ${abs}`;
}

/** Percentual de um número que já está em % (12,3 → "12,30%"). */
export function formatPercent(v: number | null | undefined, digits = 2): string {
  return isNumber(v) ? `${clean(numberFormat(digits, digits).format(v))}%` : EMPTY;
}

/** Percentual com sinal explícito (+1,20% / −0,40%). */
export function formatSignedPercent(v: number | null | undefined, digits = 2): string {
  if (!isNumber(v)) return EMPTY;
  const abs = clean(numberFormat(digits, digits).format(Math.abs(v)));
  if (v > 0) return `+${abs}%`;
  return v < 0 ? `−${abs}%` : `${abs}%`;
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return EMPTY;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : EMPTY;
}

/** Data e hora de São Paulo: 15/12/2026 14:30. */
export function formatDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

/** 14 dígitos → 00.000.000/0000-00; o que não tem 14 dígitos volta como veio. */
export function formatCnpj(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  if (digits.length !== 14) return value ?? EMPTY;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

/** O tom de um número pelo sinal. */
export function toneOfSign(v: number | null | undefined): 'positive' | 'negative' | 'neutral' {
  if (!isNumber(v) || v === 0) return 'neutral';
  return v > 0 ? 'positive' : 'negative';
}

/** Um nome de arquivo sem acento nem caractere perigoso. */
export function fileSafe(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}
