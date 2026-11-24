import { z } from 'zod';

import { emptyFlowRow, type FlowRow } from './cashFlow';
import {
  LEGACY_FLOW_COLUMNS,
  type LegacyEquityExport,
  type LegacyMeasurementRecord,
  type LegacyMovementRecord,
  type LegacyProjectionRecord,
  type LegacyProjectRecord,
  type LegacyValuationRecord,
} from './legacyImport';

/**
 * A leitura da pasta `exportacao/` do pacote real-estate-equity (o que o sistema anterior gerou):
 * valida cada arquivo na borda (Zod) e devolve a exportação no formato do planejador. Recebe uma
 * função que lê o texto de um arquivo pelo nome, para servir à carga, aos testes e a quem tiver os
 * bytes em memória.
 */

/** Os arquivos da exportação que entram no lote (cada um é guardado bruto pelo hash). */
export const LEGACY_EXPORT_FILES = [
  'empreendimentos.json',
  'fluxos.csv',
  'projecoes.csv',
  'aportes.csv',
  'valuations.json',
  'realizados.json',
  'aceitacao.json',
] as const;

const number = (text: string | undefined): number | null => {
  if (text === undefined || text.trim() === '') return null;
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error(`Número inválido: "${text}".`);
  return value;
};

/** CSV do pacote: separador `;`, decimais com ponto, UTF-8, sem aspas. */
export function parseCsv(text: string): Record<string, string>[] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const [header, ...lines] = clean.split(/\r?\n/).filter((line) => line.trim() !== '');
  const columns = header.split(';');
  return lines.map((line) => {
    const cells = line.split(';');
    return Object.fromEntries(columns.map((column, i) => [column, cells[i] ?? '']));
  });
}

const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  cidade: z.string().nullable(),
  estado: z.string().nullable(),
  status: z.string().nullable(),
  vgv: z.number().nullable(),
  custo_total: z.number().nullable(),
  unidades: z.number().nullable(),
  start_date: z.string().nullable(),
  notes: z.string().nullable(),
});
const valuationSchema = z.object({
  empreendimento_id: z.string(),
  ref_date: z.string(),
  method: z.string(),
  fair_value: z.number(),
  note: z.string().nullable(),
});
const measurementSchema = z.object({
  empreendimento_id: z.string(),
  ref_date: z.string(),
  obra_pct: z.number().nullable(),
  vendas_pct: z.number().nullable(),
  custo_acum: z.number().nullable(),
  receita_acum: z.number().nullable(),
});
const referenceSchema = z.object({ data_de_referencia: z.string() });

/** O código da planilha está na primeira linha das notas ("Código na planilha: 6.3"). */
const codeOf = (notes: string | null): string | null =>
  notes?.match(/^Código na planilha:\s*(\S+)/m)?.[1] ?? null;

export function parseLegacyExport(read: (name: string) => string): LegacyEquityExport {
  const projects: LegacyProjectRecord[] = z
    .array(projectSchema)
    .parse(JSON.parse(read('empreendimentos.json')))
    .map((p) => ({
      projectId: p.id,
      name: p.name,
      code: codeOf(p.notes),
      city: p.cidade,
      state: p.estado,
      phase: p.status,
      vgv: p.vgv,
      totalCost: p.custo_total,
      units: p.unidades,
      startDate: p.start_date,
    }));

  const flowRows = parseCsv(read('fluxos.csv')).map((record) => {
    const row: FlowRow = { ...emptyFlowRow(record.ref_month), event: record.evento || null };
    for (const [legacy, key] of Object.entries(LEGACY_FLOW_COLUMNS)) {
      (row as unknown as Record<string, number | null>)[key] = number(record[legacy]);
    }
    return { projectId: record.empreendimento_id, row };
  });

  const projections: LegacyProjectionRecord[] = parseCsv(read('projecoes.csv')).map((r) => ({
    projectId: r.empreendimento_id,
    month: r.ref_month,
    beforeFinancing: number(r.antes_fin),
    afterFinancing: number(r.apos_fin),
  }));

  const movements: LegacyMovementRecord[] = parseCsv(read('aportes.csv')).map((r) => {
    const kind = r.tipo === 'aporte' || r.tipo === 'distribuicao' ? r.tipo : null;
    if (!kind) throw new Error(`Tipo de movimento desconhecido: "${r.tipo}".`);
    return {
      projectId: r.empreendimento_id,
      date: r.data,
      kind,
      value: number(r.valor) ?? NaN,
      note: r.notas || null,
    };
  });

  const valuations: LegacyValuationRecord[] = z
    .array(valuationSchema)
    .parse(JSON.parse(read('valuations.json')))
    .map((v) => ({
      projectId: v.empreendimento_id,
      date: v.ref_date,
      method: v.method,
      value: v.fair_value,
      note: v.note,
    }));

  const measurements: LegacyMeasurementRecord[] = z
    .array(measurementSchema)
    .parse(JSON.parse(read('realizados.json')))
    .map((m) => ({
      projectId: m.empreendimento_id,
      date: m.ref_date,
      constructionPct: m.obra_pct,
      salesPct: m.vendas_pct,
      accumulatedRevenue: m.receita_acum,
      accumulatedCost: m.custo_acum,
    }));

  const referenceDate = referenceSchema.parse(
    JSON.parse(read('aceitacao.json')),
  ).data_de_referencia;
  return { referenceDate, projects, flowRows, movements, valuations, measurements, projections };
}
