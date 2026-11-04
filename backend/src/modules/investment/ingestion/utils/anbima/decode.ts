/**
 * Bytes do arquivo → texto. Sempre ISO-8859-1 (pacote, regra 17): é o que Vórtx e BTG
 * declaram, e sem isso os nomes com acento quebram. O hash é calculado sobre os bytes, nunca
 * sobre o texto.
 */
export function decodeAnbimaFile(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}
