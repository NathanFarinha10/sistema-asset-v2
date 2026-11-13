import type { RequestHandler } from 'express';

import { dayInSaoPaulo } from '@shared/domain/calendar';
import { metric } from '@shared/domain/metrics';

import type { DayQuery } from '../schemas/closingSchemas';
import { closingService } from '../services/closingService';
import { CLOSING_STATUS_LABELS, CLOSING_VERSION } from '../utils/closing';
import { CONTROL_LABELS, CONTROL_STATUS_LABELS } from '../utils/controls';

const METRICS = ['fechamento_do_dia', 'cota_oficial_vs_gerencial'];

/** Dashboard Geral › Dia da operação: o dia fechou? */
export const getDay: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as DayQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const d = await closingService.day(date);
    const c = d.closing;
    res.json({
      dia: {
        data: c.date,
        ultima_data_sistema: c.lastSystemDate,
        versao: CLOSING_VERSION,
        total: c.total,
        pendentes: c.pending,
        por_situacao: c.byStatus,
        pl_recebido: c.receivedNetAssets,
        classes: c.lines.map((l) => {
          const p = l.positionId ? d.positionByClass.get(l.classId) : undefined;
          return {
            fundo_id: l.fundId,
            fundo_nome: l.fundName,
            classe_id: l.classId,
            classe_nome: l.className,
            situacao: l.status,
            situacao_nome: CLOSING_STATUS_LABELS[l.status],
            carteira_id: l.positionId,
            pl: l.netAssets,
            ultima_data: l.lastDate,
            dias_sem_carteira: l.daysWithout,
            fonte: p?.source ?? null,
            reconstrucao: p?.reconstruction ?? null,
            arquivo: p?.fileName ?? null,
            recebido_em: p?.receivedAt.toISOString() ?? null,
          };
        }),
        livros: d.books.map((b) => ({
          classe_id: b.classId,
          fundo_nome: b.fundName,
          classe_nome: b.className,
          corte: b.cutoffDate,
          cota_oficial: b.valuation?.officialQuotaValue ?? b.officialQuota,
          cota_gerencial: b.valuation?.quotaValue ?? null,
          diferenca_pb: b.valuation?.differenceBps ?? null,
          selo: b.valuation?.status ?? null,
          calculada_em: b.valuation?.runAt.toISOString() ?? null,
        })),
        controles: {
          resumo: {
            fundos: d.controlsSummary.funds,
            em_dia: d.controlsSummary.upToDate,
            defasados: d.controlsSummary.behind,
            nunca_avaliados: d.controlsSummary.never,
            rompimentos_abertos: d.controlsSummary.openBreaches,
            sob_pressao: d.controlsSummary.underPressure,
          },
          fundos: d.controls.map((f) => ({
            fundo_id: f.fundId,
            fundo_nome: f.fundName,
            ultima_carteira: f.latestPortfolio,
            controles: f.states.map((s) => ({
              controle: s.control,
              controle_nome: CONTROL_LABELS[s.control],
              situacao: s.status,
              situacao_nome: CONTROL_STATUS_LABELS[s.status],
              carteira_lida: s.baseDate,
              avaliado_em: s.runAt,
              disparo: s.trigger,
            })),
            rompimentos_abertos: f.openBreaches,
            rompimentos_bloqueantes: f.blockingBreaches,
            sob_pressao: f.underPressure,
          })),
        },
        liquidacoes: d.settlements.map((s) => ({
          lancamento_id: s.id,
          fundo_nome: s.fundName,
          classe_nome: s.className,
          tipo: s.kind,
          data_operacao: s.tradeDate,
          descricao: s.description,
          caixa: s.cash,
        })),
        metricas: METRICS.map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
      },
    });
  } catch (error) {
    next(error);
  }
};
