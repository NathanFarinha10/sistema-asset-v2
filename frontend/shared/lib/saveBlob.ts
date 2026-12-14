/**
 * Entrega um arquivo ao usuário pelo navegador (o download de um PDF ou planilha que a API gerou).
 * Só roda no navegador.
 */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // O navegador ainda lê o endereço depois do clique: soltá-lo na hora cancelaria o download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Um nome de arquivo sem acento, espaço nem caractere que o sistema de arquivos recuse. */
export function safeFileName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}
