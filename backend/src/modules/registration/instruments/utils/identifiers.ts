/**
 * O que identifica um papel e o que só parece identificar (AGENTS.md, regra de dado 2).
 *
 * Cada regra aqui veio de um erro real do sistema anterior (pacote cadastro-mestre,
 * "Identificadores de preenchimento").
 */

/** ISIN de preenchimento: `BR0000000000`, só zeros ou vazio (`isinReal`, §20). */
const PLACEHOLDER_ISIN = [/^BR0{6,}$/, /^0+$/];

/** "ISIN" do caixa no XML: é o `isininstituicao`, que identifica o banco (§29). */
const BANK_PSEUDO_ISINS = new Set(['BRBPAC', 'BRISIN']);

const ISIN_SHAPE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

/**
 * O `codativo` do título público no XML é o código SELIC do **tipo**, igual para todos os
 * vencimentos. Ele diz o tipo, nunca o papel (§29).
 */
export const SELIC_TYPE_CODES: Record<string, string> = {
  '100000': 'LTN',
  '210100': 'LFT',
  '760199': 'NTN-B',
  '950199': 'NTN-F',
};

/** Prefixo do ISIN de título público emitido pelo Tesouro. */
const STN_ISIN_PREFIX = 'BRSTN';

/** Código CETIP de título privado, como `22G0893940` ou `09H00003977-`. */
const CETIP_CODE = /^\d{2}[A-L]\d{7,8}-?$/;

/** Ticker de bolsa: quatro letras, um ou dois dígitos e, às vezes, uma letra (`PETR4`, `HGAG11`, `IFCM1`). */
const TICKER = /^[A-Z]{4}\d{1,2}[A-Z]?$/;

/** Descrições que o parser gera quando o arquivo não traz nada, e as genéricas da memória. */
const GENERIC_DESCRIPTIONS = new Set([
  'caixa',
  'titulo publico',
  'titulo privado',
  'acao/cota listada',
  'cota de fundo',
  'operacao compromissada',
  'operacoes compromissadas',
  'compromissadas',
]);

/** As grafias genéricas de compromissada da memória: viram operação de caixa, não papel. */
const GENERIC_REPO_LABELS = new Set([
  'operacao compromissada',
  'operacoes compromissadas',
  'compromissadas',
]);

export function isGenericRepoLabel(label: string | null | undefined): boolean {
  return GENERIC_REPO_LABELS.has(fold(label ?? ''));
}

const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const clean = (value: string | null | undefined): string => (value ?? '').trim().toUpperCase();

/** O ISIN quando ele identifica um papel; `null` para preenchimento, banco ou forma inválida. */
export function realIsin(value: string | null | undefined): string | null {
  const isin = clean(value);
  if (!isin) return null;
  if (PLACEHOLDER_ISIN.some((pattern) => pattern.test(isin))) return null;
  if (BANK_PSEUDO_ISINS.has(isin)) return null;
  return ISIN_SHAPE.test(isin) ? isin : null;
}

export function isPublicBondIsin(isin: string): boolean {
  return isin.startsWith(STN_ISIN_PREFIX);
}

/** O tipo do título público pelo código SELIC (`210100` → `LFT`); `null` se não for um. */
export function selicTypeName(code: string | null | undefined): string | null {
  return SELIC_TYPE_CODES[clean(code)] ?? null;
}

export function isCetipCode(code: string | null | undefined): boolean {
  return CETIP_CODE.test(clean(code));
}

export function isTicker(code: string | null | undefined): boolean {
  return TICKER.test(clean(code));
}

export function isGenericDescription(description: string | null | undefined): boolean {
  return GENERIC_DESCRIPTIONS.has(fold(description ?? ''));
}

/**
 * O ISIN de uma classe de fundo da casa numa linha de título privado é suspeito: o XML do
 * FII HIGH traz o CRI "09H00003977-" com o ISIN `BR0E33CTF018`, que é a classe SUB
 * (pacote cadastro-mestre, Armadilha 3). `houseClassIsins` são os ISINs das classes dos
 * fundos da gestora.
 */
export function isSuspiciousPrivateCreditIsin(
  isin: string,
  houseClassIsins: ReadonlySet<string>,
): boolean {
  return houseClassIsins.has(isin) || isFundQuotaIsin(isin);
}

/** ISIN de cota de fundo: a ANBIMA usa "CTF" nas posições 7 a 9 (`BRHABTCTF001`). */
export function isFundQuotaIsin(isin: string): boolean {
  return isin.slice(6, 9) === 'CTF';
}

/**
 * Título público sem ISIN pelo nome da memória: "LFT REF 01/09/2026" é a LFT que vence em
 * 01/09/2026. Devolve o tipo SELIC e o vencimento, ou `null`.
 */
export function publicBondFromLabel(label: string): { selicCode: string; maturity: string } | null {
  const match = /\b(LTN|LFT|NTN-?B|NTN-?F)\b.*?(\d{2})\/(\d{2})\/(\d{4})/i.exec(label);
  if (!match) return null;
  const typeName = match[1].toUpperCase().replace(/^NTN(?=[BF]$)/, 'NTN-');
  const selicCode = Object.entries(SELIC_TYPE_CODES).find(([, name]) => name === typeName)?.[0];
  if (!selicCode) return null;
  return { selicCode, maturity: `${match[4]}-${match[3]}-${match[2]}` };
}

/**
 * Nome de título público gerado do tipo e do vencimento, nunca copiado do arquivo (no XML,
 * sete títulos diferentes se chamavam "100000 (compromissada)"). Sem vencimento conhecido,
 * o ISIN entra no lugar dele.
 */
export function publicBondName(
  typeName: string,
  maturity: string | null,
  isin: string | null,
): string {
  if (maturity) {
    const [year, month, day] = maturity.split('-');
    return `${typeName} ${day}/${month}/${year}`;
  }
  return isin ? `${typeName} (${isin})` : typeName;
}

/** Normaliza o rótulo de uma fonte para comparação: sem acento, caixa ou espaço sobrando. */
export const foldLabel = fold;
