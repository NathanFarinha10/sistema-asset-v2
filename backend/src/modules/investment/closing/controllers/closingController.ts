import type { RequestHandler } from 'express';

import { dayInSaoPaulo } from '@shared/domain/calendar';
import { metric } from '@shared/domain/metrics';

import type { DayQuery, UpcomingQuery } from '../schemas/closingSchemas';
import { closingService } from '../services/closingService';
import { CLOSING_STATUS_LABELS, CLOSING_VERSION } from '../utils/closing';
import { CONTROL_LABELS, CONTROL_STATUS_LABELS } from '../utils/controls';
import { AGENDA_CATEGORY_LABELS, ASSET_EVENT_LABELS } from '../utils/upcoming';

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

/** Dashboard Geral › Operações: os eventos agendados dos fundos e dos ativos. */
export const getUpcoming: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as UpcomingQuery;
    const date = query.data ?? dayInSaoPaulo(new Date());
    const u = await closingService.upcoming(date, query.dias);
    const fundName = (id: string) => u.labels.funds.get(id) ?? id;
    res.json({
      eventos: {
        de: date,
        ate: u.to,
        fundos: u.agenda.map((a) => ({
          id: a.id,
          data: a.date,
          atrasado: a.date < date,
          titulo: a.title,
          categoria: a.category,
          categoria_nome: AGENDA_CATEGORY_LABELS[a.category] ?? a.category,
          fundo_id: a.fundId,
          fundo: fundName(a.fundId),
          classe: a.classId ? (u.labels.classes.get(a.classId) ?? null) : null,
        })),
        ativos: [
          ...u.maturities.map((m) => ({
            chave: `vencimento:${m.key}`,
            data: m.date,
            tipo: 'vencimento',
            tipo_nome: 'Vencimento',
            instrumento_id: m.instrumentId,
            ativo: m.instrumentId
              ? (u.instruments.get(m.instrumentId) ?? m.description)
              : m.description,
            fundos: m.fundIds.map(fundName),
            valor_na_carteira: Math.round(m.value * 100) / 100,
            valor_por_unidade: null,
          })),
          ...u.payments.map((p) => ({
            chave: `pagamento:${p.id}`,
            data: p.date,
            tipo: p.kind,
            tipo_nome: ASSET_EVENT_LABELS[p.kind] ?? p.kind,
            instrumento_id: p.instrumentId,
            ativo: u.instruments.get(p.instrumentId) ?? p.instrumentId,
            fundos: [],
            valor_na_carteira: null,
            valor_por_unidade: p.perUnit,
          })),
        ].sort((a, b) => a.data.localeCompare(b.data)),
      },
    });
  } catch (error) {
    next(error);
  }
};
