import type { RequestHandler } from 'express';

import type { PriceCheck } from '@shared/domain/pricing';

import { getManagerScope } from '../../../../api/middlewares';
import type { AnnulBody, ManualBody, OverviewQuery } from '../schemas/priceSchemas';
import { POLICY_INFO, priceService } from '../services/priceService';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const round = (value: number, digits = 4) => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

const checkOut = (c: PriceCheck) => ({
  preco: c.chosen?.price ?? null,
  fonte: c.chosen?.source ?? null,
  data: c.chosen?.date ?? null,
  idade_dias: c.chosen?.ageDays ?? null,
  preco_anterior: c.previous?.price ?? null,
  fonte_anterior: c.previous?.source ?? null,
  data_anterior: c.previous?.date ?? null,
  variacao_pct: c.changePct === null ? null : round(c.changePct),
  marcas: c.flags,
});

const policyOut = () => ({
  versao_do_motor: POLICY_INFO.methodVersion,
  versao_da_politica: POLICY_INFO.policy.version,
  precedencia: POLICY_INFO.policy.precedence,
  precedencia_fundo_da_casa: POLICY_INFO.policy.houseFundPrecedence,
  antigo_apos_dias: POLICY_INFO.policy.staleAfterDays,
  variacao_limite_pct: POLICY_INFO.policy.jumpPct,
  janela_dias: POLICY_INFO.lookbackDays,
});

export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as OverviewQuery;
    const o = await priceService.overview(q.data ?? null, new Date(), await getManagerScope(req));
    res.json({
      precos: {
        data: o.day,
        politica: policyOut(),
        carteiras: o.portfolios,
        totais: {
          ativos: o.totals.assets,
          com_preco: o.totals.priced,
          sem_preco: o.totals.missing,
          antigos: o.totals.stale,
          fora_do_padrao: o.totals.jumps,
          manuais: o.totals.manual,
        },
        linhas_sem_cadastro: { quantidade: o.unmatched.count, valor: round(o.unmatched.value, 2) },
        pedidos_pendentes: o.pendingRequests,
        ativos: o.rows.map((r) => ({
          instrumento_id: r.instrumentId,
          nome: r.name,
          categoria: r.category,
          fundo_da_casa: r.houseFund,
          ...checkOut(r.check),
          valor_nas_carteiras: round(r.value, 2),
          carteiras: r.holders.map((h) => ({
            classe_id: h.classId,
            fundo: h.fundName,
            classe: h.className,
            valor: round(h.value, 2),
          })),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getInstrument: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const q = req.query as unknown as OverviewQuery;
    const d = await priceService.instrument(
      req.params.id,
      q.data ?? null,
      new Date(),
      await getManagerScope(req),
    );
    const name = (id: string | null) => (id ? (d.people.get(id) ?? null) : null);
    res.json({
      ativo: {
        instrumento_id: req.params.id,
        nome: d.name,
        categoria: d.category,
        fundo_da_casa: d.houseFund,
        data_referencia: d.day,
        ...checkOut(d.check),
        observacoes: d.observations.map((o) => ({
          data: o.date,
          fonte: o.source,
          preco: o.price,
          fundo: o.fundName,
          classe: o.className,
          referencia: o.ref,
        })),
        precos_manuais: d.manual.map((m) => ({
          id: m.id,
          data: iso(m.priceDate),
          preco: Number(m.price),
          motivo: m.reason,
          pedido_por: name(m.requestedBy),
          aprovado_por: name(m.approvedBy),
          registrado_em: m.createdAt.toISOString(),
          anulado_em: m.annulledAt?.toISOString() ?? null,
          anulado_por: name(m.annulledBy),
          motivo_da_anulacao: m.annulReason,
          pedido_de_anulacao_id: d.pendingAnnulments.get(m.id) ?? null,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postManual: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as ManualBody;
    const r = await priceService.requestManual(
      { instrumentId: b.instrumento_id, date: b.data, price: b.preco, reason: b.motivo },
      actor(req),
    );
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};

export const postAnnul: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as AnnulBody;
    const r = await priceService.requestAnnulment(req.params.id, b.motivo, actor(req));
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};
