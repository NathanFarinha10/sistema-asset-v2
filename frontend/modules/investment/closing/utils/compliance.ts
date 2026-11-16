import type { DayView } from '../schemas/closing.schemas';

/**
 * O enquadramento de cada fundo na coluna de "Carteiras do dia" (pedido do usuário de
 * 16/11/2026): o da última avaliação, sobre a carteira mais recente do fundo, ainda que não
 * seja a do dia. A tela só lê o resultado do Enquadramento; não avalia nada.
 */
export type ComplianceState =
  | { kind: 'enquadrado'; baseDate: string | null }
  | { kind: 'rompido'; open: number; blocking: number; baseDate: string | null }
  | { kind: 'nao_avaliado' };

export function complianceOf(controls: DayView['controles'], fundId: string): ComplianceState {
  const fund = controls?.fundos.find((f) => f.fundo_id === fundId);
  const check = fund?.controles.find((c) => c.controle === 'enquadramento');
  if (!fund || !check || check.situacao === 'nunca') return { kind: 'nao_avaliado' };
  if (fund.rompimentos_abertos > 0) {
    return {
      kind: 'rompido',
      open: fund.rompimentos_abertos,
      blocking: fund.rompimentos_bloqueantes,
      baseDate: check.carteira_lida,
    };
  }
  return { kind: 'enquadrado', baseDate: check.carteira_lida };
}

export function complianceLabel(state: ComplianceState): string {
  if (state.kind === 'nao_avaliado') return 'Não avaliado';
  if (state.kind === 'enquadrado') return 'Enquadrado';
  const breaches = state.open === 1 ? '1 rompimento' : `${state.open} rompimentos`;
  return state.blocking > 0 ? `Desenquadrado · ${breaches}` : `Com alerta · ${breaches}`;
}
