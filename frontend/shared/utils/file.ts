/**
 * Utilitários de arquivo para quem anexa e baixa documentos: o tamanho como a tela mostra e a
 * entrega de um arquivo ao navegador. Promovido a `shared/` porque cada módulo de documentos
 * repetia a mesma conta.
 */

/** O tamanho como a tela mostra: KB (no mínimo 1) até 1 MB, e MB com uma casa a partir daí. */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1_048_576) {
    return `${(bytes / 1_048_576).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('pt-BR')} KB`;
}

/** Entrega um arquivo já baixado ao navegador, com o nome dado. Só roda no navegador. */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
