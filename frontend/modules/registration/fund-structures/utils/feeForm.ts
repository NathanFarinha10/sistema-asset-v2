import type { FeeFormData } from '../schemas/fundExtras.schemas';
import type { FeePayload } from '../services/fund.service';

import { formatFee } from './fundQuery';

/** O formulário da taxa vira o corpo da API: texto vazio é "sem valor" e não vai. */

const SHEET_FEES = [
  ['gestao', 'Gestão'],
  ['administracao', 'Administração'],
  ['custodia', 'Custódia'],
] as const;

/**
 * As taxas que só a ficha tem (vieram da carga inicial): gestão, administração e custódia do fundo
 * sem uma taxa vigente do mesmo tipo no cronograma. As que já estão no cronograma não se repetem.
 */
export function feesOnlyInSheet(
  sheet: { gestao: number | null; administracao: number | null; custodia: number | null },
  current: readonly { tipo: { codigo: string }; classe: unknown }[]
): [string, string][] {
  const inSchedule = new Set(
    current.filter((fee) => fee.classe === null).map((f) => f.tipo.codigo)
  );
  return SHEET_FEES.flatMap(([code, name]): [string, string][] => {
    const value = formatFee(sheet[code]);
    return value === null || inSchedule.has(code) ? [] : [[name, value]];
  });
}

const number = (value: string): number | null => (value === '' ? null : Number(value));

export const EMPTY_FEE_FORM = {
  tipo_id: '',
  classe_id: '',
  base: 'patrimonial' as const,
  taxa: '',
  minimo_mensal: '',
  condicoes: [] as { ate_mes: string; taxa: string; minimo_mensal: string }[],
  desde: '',
  observacoes: '',
};

export function toFeePayload(data: FeeFormData): FeePayload {
  return {
    tipo_id: data.tipo_id,
    ...(data.classe_id ? { classe_id: data.classe_id } : {}),
    base: data.base,
    taxa: number(data.taxa),
    minimo_mensal: number(data.minimo_mensal),
    condicoes_iniciais: data.condicoes.map((step) => ({
      ate_mes: Number(step.ate_mes),
      taxa: number(step.taxa),
      minimo_mensal: number(step.minimo_mensal),
    })),
    ...(data.desde ? { desde: data.desde } : {}),
    ...(data.observacoes ? { observacoes: data.observacoes } : {}),
  };
}
