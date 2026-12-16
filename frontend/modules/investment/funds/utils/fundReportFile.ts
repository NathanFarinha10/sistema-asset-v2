import { safeFileName } from '@/shared/lib/saveBlob';

/** O contexto da página (data-base e conhecimento) mais a subclasse escolhida, para a API. */
export function fundReportQuery(contextQuery: string, classId: string | null): URLSearchParams {
  const query = new URLSearchParams(contextQuery);
  if (classId) query.set('classe', classId);
  return query;
}

/** O nome do arquivo baixado: fundo, subclasse e data-base, sem acento nem espaço. */
export function fundReportFileName(
  fundName: string,
  className: string | null,
  referenceDate: string | null
): string {
  const parts = ['Relatorio_Gerencial', safeFileName(fundName)];
  if (className) parts.push(safeFileName(className));
  if (referenceDate) parts.push(referenceDate);
  return `${parts.filter(Boolean).join('_')}.pdf`;
}
