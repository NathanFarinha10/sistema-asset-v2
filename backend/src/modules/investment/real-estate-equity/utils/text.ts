/** Sem acento, caixa nem espaço sobrando: a forma em que os rótulos da planilha se comparam. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
