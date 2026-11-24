import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';

import type { InstrumentDetailQuery, UpdateOwnershipBody } from '../schemas/instrumentSchemas';
import { instrumentOwnershipService } from '../services/instrumentOwnershipService';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);

/** Cadastro › Instrumentos › Participação: o quadro societário e o que o instrumento detém. */
export const getOwnership: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as InstrumentDetailQuery;
    const asOf = asOfFromDates(query.data, query.conhecido, new Date());
    const result = await instrumentOwnershipService.get(req.params.id, asOf);
    const node = (n: (typeof result.detem)[number]): Record<string, unknown> => ({
      instrumento_id: n.instrumentId,
      nome: n.name,
      categoria: n.category,
      percentual: n.pct,
      percentual_efetivo: n.effectivePct,
      detem: n.children.map(node),
    });
    res.json({
      quadro: {
        socios: result.quadro.holders.map((holder) => ({
          instrumento_id: holder.instrumentId,
          nome: holder.instrumentId ? holder.instrumentName : holder.name,
          categoria: holder.category,
          percentual: holder.pct,
        })),
        soma: result.quadro.summary.sum,
        sem_percentual: result.quadro.summary.withoutPct,
        falta_para_100: result.quadro.summary.remainder,
        vigente_desde: day(result.quadro.validFrom),
        fonte: result.quadro.source,
        observacao: result.quadro.note,
      },
      detem: result.detem.map(node),
      historico: result.historico.map((row) => ({
        id: row.id,
        vigente_desde: day(row.validFrom),
        vigente_ate: day(row.validTo),
        conhecido_desde: row.knownFrom.toISOString(),
        fonte: row.source,
        observacao: row.note,
        registrado_por: row.recordedBy,
        socios: row.holders,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const updateOwnership: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as UpdateOwnershipBody;
    const result = await instrumentOwnershipService.replace(
      req.params.id,
      {
        holders: body.socios.map((s) => ({
          instrumentId: s.instrumento_id,
          name: s.nome,
          pct: s.percentual,
        })),
        effectiveFrom: body.vigente_desde ?? null,
        note: body.motivo,
      },
      actor(req),
    );
    res.json({ soma: result.sum });
  } catch (error) {
    next(error);
  }
};
