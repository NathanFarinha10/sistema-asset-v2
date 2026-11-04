/**
 * O ISIN que identifica um papel e o que só parece identificar (AGENTS.md, regra de dado 2).
 *
 * Usado pelo cadastro mestre (casamento de identificadores) e pela ingestão (linha do XML,
 * classe do header). Veio do `isinReal` do sistema anterior (§20), com o caixa (§29).
 */

/** ISIN de preenchimento: `BR0000000000` ou só zeros. */
const PLACEHOLDER_ISIN = [/^BR0{6,}$/, /^0+$/];

/** "ISIN" do caixa no XML: é o `isininstituicao`, que identifica o banco (§29). */
const BANK_PSEUDO_ISINS = new Set(['BRBPAC', 'BRISIN']);

const ISIN_SHAPE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

const clean = (value: string | null | undefined): string => (value ?? '').trim().toUpperCase();

/** O ISIN quando ele identifica um papel; `null` para preenchimento, banco ou forma inválida. */
export function realIsin(value: string | null | undefined): string | null {
  const isin = clean(value);
  if (!isin) return null;
  if (PLACEHOLDER_ISIN.some((pattern) => pattern.test(isin))) return null;
  if (BANK_PSEUDO_ISINS.has(isin)) return null;
  return ISIN_SHAPE.test(isin) ? isin : null;
}

/** ISIN de preenchimento (não o vazio): quem o manda quis dizer "não tenho". */
export function isPlaceholderIsin(value: string | null | undefined): boolean {
  const isin = clean(value);
  return isin !== '' && PLACEHOLDER_ISIN.some((pattern) => pattern.test(isin));
}
