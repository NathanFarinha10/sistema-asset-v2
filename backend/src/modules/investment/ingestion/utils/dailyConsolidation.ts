import { AppError } from '@shared/errors';

import type { DailySubmission } from '../schemas/dailyPortfolioSchemas';

import { reconcilePosition } from './anbima/checks';
import type { LineDraft, PositionDraft } from './positionDraft';

export const DAILY_CONSOLIDATION_VERSION = '1.0.0';

const cents = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;

export function consolidateDailyPortfolio(
  draft: PositionDraft,
  adjustments: DailySubmission['ajustes'],
  additions: ReadonlyMap<string, LineDraft>,
  extras: ReadonlyMap<string, LineDraft> = new Map(),
): PositionDraft {
  if (adjustments.length === 0) return draft;
  const lines = new Map(draft.lines.map((line) => [line.order, line]));
  const header = { ...draft.block.header };
  let nextOrder = Math.max(0, ...lines.keys()) + 1;
  const adjusted = new Set<string>();
  for (const adjustment of adjustments) {
    const key =
      adjustment.tipo === 'saldo'
        ? adjustment.campo
        : adjustment.tipo === 'incluir' || adjustment.tipo === 'novo'
          ? adjustment.instrumento
          : String(adjustment.ordem);
    if (adjusted.has(key)) {
      throw new AppError('Há mais de um ajuste para a mesma posição ou saldo.', 422, {
        code: 'AJUSTE_REPETIDO',
      });
    }
    adjusted.add(key);
    if (adjustment.tipo === 'saldo') {
      header[adjustment.campo] = adjustment.valor;
      continue;
    }
    if (adjustment.tipo === 'incluir') {
      const line = additions.get(adjustment.instrumento);
      if (!line || draft.lines.some((item) => item.instrumentId === adjustment.instrumento)) {
        throw new AppError(
          'Selecione um ativo da carteira paralela que ainda não está no XML.',
          422,
          { code: 'ATIVO_INDISPONIVEL' },
        );
      }
      lines.set(nextOrder, { ...line, order: nextOrder });
      nextOrder += 1;
      continue;
    }
    if (adjustment.tipo === 'novo') {
      const line = extras.get(adjustment.instrumento);
      if (!line) {
        throw new AppError('Ativo do cadastro não encontrado para incluir.', 422, {
          code: 'ATIVO_INDISPONIVEL',
        });
      }
      if (draft.lines.some((item) => item.instrumentId === adjustment.instrumento)) {
        throw new AppError('O ativo já está na carteira: altere a posição dele.', 422, {
          code: 'ATIVO_JA_NA_CARTEIRA',
        });
      }
      lines.set(nextOrder, {
        ...line,
        order: nextOrder,
        quantity: Math.abs(adjustment.quantidade),
        unitPrice: adjustment.preco,
        marketValue: adjustment.valor,
        operation: adjustment.quantidade < 0 ? 'V' : 'C',
        notional: Math.abs(adjustment.valor),
      });
      nextOrder += 1;
      continue;
    }
    const line = lines.get(adjustment.ordem);
    if (!line) {
      throw new AppError('A posição do XML mudou. Atualize a carteira.', 409, {
        code: 'LINHA_DESATUALIZADA',
      });
    }
    if (adjustment.tipo === 'retirar') lines.delete(adjustment.ordem);
    else
      lines.set(adjustment.ordem, {
        ...line,
        quantity: adjustment.quantidade,
        unitPrice: adjustment.preco,
        marketValue: adjustment.valor,
      });
  }
  const consolidatedLines = [...lines.values()];
  header.valorativos = cents(
    consolidatedLines.reduce((total, line) => total + line.marketValue, 0),
  );
  header.patliq = cents(
    header.valorativos +
      (header.valorreceber ?? 0) -
      (header.valorpagar ?? 0) +
      (header.vlcotasemitir ?? 0) -
      (header.vlcotasresgatar ?? 0),
  );
  if (header.quantidade > 0) header.valorcota = header.patliq / header.quantidade;
  const checks = reconcilePosition(header, consolidatedLines, draft.provisions);
  return { ...draft, block: { ...draft.block, header }, lines: consolidatedLines, ...checks };
}
