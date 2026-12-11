import type { BarGroup } from '@/shared/components/ui/BarChart';

import type { PaymentsSeries, UploadAnalysis } from '../schemas/upload.schemas';

/** O mês `AAAA-MM` como `MM/AA`, o rótulo curto do eixo. */
export const shortMonth = (month: string) => `${month.slice(5, 7)}/${month.slice(2, 4)}`;

/** O mês `AAAA-MM` como `MM/AAAA`. */
export const fullMonth = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

/** Quanto o painel mostra de histórico por padrão. */
export const SERIES_MONTHS = 15;

/** O recebimento por mês em grupos de barra. O mês sem dado leva `*`: lacuna não é zero. */
export function receiptGroups(series: PaymentsSeries): BarGroup[] {
  return series.recebimentos.pontos.map((point) => ({
    label: point.conhecido ? shortMonth(point.mes) : `${shortMonth(point.mes)}*`,
    values: { recebido: point.valor },
  }));
}

/** O rastro por safra: do que venceu no mês, o que foi pago e o que segue em aberto. */
export function vintageGroups(series: PaymentsSeries): BarGroup[] {
  return series.rastro.pontos.map((point) => ({
    label: shortMonth(point.mes),
    values: { pago: point.pago, em_aberto: point.em_aberto },
  }));
}

/** O texto da cobertura de um veículo: o intervalo e os meses que faltam nele. */
export function coverageText(row: PaymentsSeries['cobertura'][number]): string {
  const range = `${fullMonth(row.primeiro_mes)} a ${fullMonth(row.ultimo_mes)}`;
  const missing = row.meses_sem_dado.length;
  return missing === 0
    ? `${range}, sem lacunas`
    : `${range}, faltam ${missing} ${missing === 1 ? 'mês' : 'meses'}: ${row.meses_sem_dado.map(fullMonth).join(', ')}`;
}

const TOTAL_LABELS: Record<string, string> = {
  linhas: 'Linhas no arquivo',
  linhas_lidas: 'Linhas lidas',
  linhas_recusadas: 'Linhas recusadas',
  sem_codigo: 'Linhas sem código',
  casadas: 'Casadas com o cadastro',
  sem_cadastro: 'Sem cadastro',
  ausentes_no_arquivo: 'Ausentes no arquivo',
  codigos_repetidos: 'Códigos repetidos',
  campos_herdados: 'Campos herdados',
  veiculos: 'Veículos',
  veiculos_novos: 'Veículos novos',
  veiculos_desconhecidos: 'Veículos desconhecidos',
  meses: 'Meses',
  com_fato_novo: 'Com fato novo',
  sem_mudanca: 'Sem mudança',
};

/** O que a gravação faria: o bloco de leitura do arquivo, qualquer que seja o tipo. */
export interface UploadReport {
  refusal: { code: string; message: string } | null;
  dataBase: string | null;
  totals: { key: string; label: string; value: number }[];
  findings: { code: string; line: number | null; message: string }[];
}

/** Os números com valor, na ordem em que o servidor os mandou; o zero de "recusadas" não polui. */
export function reportOf(analysis: UploadAnalysis): UploadReport | null {
  const raw = analysis.plano ?? analysis.leitura ?? null;
  if (!raw) return null;
  return {
    refusal: raw.recusa ? { code: raw.recusa.codigo, message: raw.recusa.mensagem } : null,
    dataBase: raw.data_base,
    totals: Object.entries(raw.totais)
      .filter(([, value]) => value !== null && value !== 0)
      .map(([key, value]) => ({
        key,
        label: TOTAL_LABELS[key] ?? key.replaceAll('_', ' '),
        value: value as number,
      })),
    findings: raw.achados.map((f) => ({
      code: f.codigo,
      line: f.linha ?? null,
      message: f.mensagem,
    })),
  };
}

/** Falta algo para gravar? O problema do formato ou do mapeamento, ou a recusa do arquivo. */
export function blockerOf(analysis: UploadAnalysis): string | null {
  return (
    analysis.problema_no_formato ??
    analysis.problema_no_mapeamento ??
    reportOf(analysis)?.refusal?.message ??
    null
  );
}

/** Há o que gravar: a leitura passou e algum fato muda. */
export function hasChanges(analysis: UploadAnalysis): boolean {
  const report = reportOf(analysis);
  if (!report || blockerOf(analysis)) return false;
  return report.totals.some((t) => t.key === 'com_fato_novo' && t.value > 0);
}

/** O tamanho do arquivo em KB ou MB, com vírgula decimal. */
export function fileSize(bytes: number): string {
  const text = (value: number) => value.toFixed(1).replace('.', ',');
  return bytes < 1024 * 1024 ? `${text(bytes / 1024)} KB` : `${text(bytes / 1024 / 1024)} MB`;
}
