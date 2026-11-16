import { foldLabel } from '@shared/domain/identity';

import { ANBIMA_SOURCE } from './anbima/layout';

/**
 * Quais arquivos reler quando o cadastro ganha identificadores (função pura). Um arquivo entra
 * se a última execução dele deixou um papel sem par (`linha_sem_par`) com um dos
 * identificadores novos. Só o XML ANBIMA se relê assim; a exportação do sistema anterior é uma
 * carga, não um arquivo de rotina.
 */

export interface FileFindings {
  fileId: string;
  source: string;
  /** Os achados da última execução: os do arquivo e os de cada carteira. */
  findings: unknown[];
}

/** `tipo:valor`, com o rótulo comparado sem acento, caixa ou espaço sobrando. */
export function identifierKey(identifier: string): string {
  const at = identifier.indexOf(':');
  if (at < 0) return identifier.trim().toUpperCase();
  const kind = identifier.slice(0, at);
  const value = identifier.slice(at + 1);
  return kind === 'rotulo_fonte'
    ? `${kind}:${foldLabel(value)}`
    : `${kind}:${value.trim().toUpperCase()}`;
}

function unmatchedIdentifiers(finding: unknown): string[] {
  if (typeof finding !== 'object' || finding === null) return [];
  const { code, details } = finding as { code?: unknown; details?: unknown };
  if (code !== 'linha_sem_par' || typeof details !== 'object' || details === null) return [];
  const list = (details as { identificadores?: unknown }).identificadores;
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
}

export function filesToRelink(files: FileFindings[], identifiers: string[]): string[] {
  const wanted = new Set(identifiers.map(identifierKey));
  if (wanted.size === 0) return [];
  return files
    .filter((file) => file.source === ANBIMA_SOURCE)
    .filter((file) =>
      file.findings.some((finding) =>
        unmatchedIdentifiers(finding).some((identifier) => wanted.has(identifierKey(identifier))),
      ),
    )
    .map((file) => file.fileId);
}
