import {
  INSTRUMENT_DOCUMENT_TYPES,
  INSTRUMENT_DOCUMENT_TYPE_LABELS,
  MANAGER_DOCUMENT_TYPES,
  MANAGER_DOCUMENT_TYPE_LABELS,
} from '@shared/domain/subjectDocuments';

import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS, type DocumentType } from './governance';
import type { SubjectKind } from './subject';

/** Os tipos de documento que cada sujeito aceita. */
export const DOCUMENT_TYPES_BY_SUBJECT: Record<SubjectKind, readonly string[]> = {
  fundo: DOCUMENT_TYPES,
  gestora: MANAGER_DOCUMENT_TYPES,
  ativo: INSTRUMENT_DOCUMENT_TYPES,
};

/** O nome do tipo de documento, por extenso, no vocabulário do sujeito. */
export function documentTypeLabel(kind: SubjectKind, type: string): string {
  if (kind === 'gestora') {
    return (MANAGER_DOCUMENT_TYPE_LABELS as Record<string, string>)[type] ?? type;
  }
  if (kind === 'ativo') {
    return (INSTRUMENT_DOCUMENT_TYPE_LABELS as Record<string, string>)[type] ?? type;
  }
  return DOCUMENT_TYPE_LABELS[type as DocumentType] ?? type;
}
