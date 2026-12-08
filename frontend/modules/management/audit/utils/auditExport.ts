import type { CsvColumn } from '@/shared/lib/exportCsv';
import type { XlsxColumn } from '@/shared/lib/exportXlsx';

import type { AuditEvent } from '../schemas/audit.schemas';

import { actorName, formatWhen, KIND_LABELS, outcomeLabel } from './auditQuery';

/** As colunas da trilha exportada: as mesmas da tela, mais a ação técnica e o e-mail. */
const COLUMNS: { title: string; value: (event: AuditEvent) => string | number | null }[] = [
  { title: 'Quando', value: (event) => formatWhen(event.em) },
  { title: 'Quem', value: actorName },
  { title: 'E-mail', value: (event) => event.pessoa?.email ?? null },
  {
    title: 'Tipo',
    value: (event) => KIND_LABELS[event.tipo as keyof typeof KIND_LABELS] ?? event.tipo,
  },
  { title: 'O que fez', value: (event) => event.resumo },
  { title: 'Área', value: (event) => event.area_nome ?? event.area },
  { title: 'Entidade', value: (event) => event.entidade },
  { title: 'Identificador', value: (event) => event.entidade_id },
  { title: 'Resultado', value: (event) => outcomeLabel(event.resultado) },
  { title: 'Status HTTP', value: (event) => event.status },
  { title: 'Rota', value: (event) => event.acao },
  { title: 'Origem (IP)', value: (event) => event.ip },
];

export const auditCsvColumns: CsvColumn<AuditEvent>[] = COLUMNS.map((column) => ({
  title: column.title,
  value: column.value,
}));

export const auditXlsxColumns: XlsxColumn<AuditEvent>[] = COLUMNS.map((column) => ({
  title: column.title,
  value: column.value,
  kind: 'texto',
}));
