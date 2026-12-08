import type { RequestHandler } from 'express';

import type { EventsQuery, ExportQuery } from '../schemas/auditSchemas';
import { auditService, EXPORT_LIMIT } from '../services/auditService';
import { areaLabel, AUDIT_KINDS, AUDIT_OUTCOMES } from '../utils/auditRules';

type Row = Awaited<ReturnType<typeof auditService.list>>['rows'][number];

const toEvent = (row: Row, names: Map<string, string>) => ({
  id: row.id,
  em: row.occurredAt.toISOString(),
  tipo: row.kind,
  pessoa: row.userId
    ? { id: row.userId, nome: names.get(row.userId) ?? row.actorEmail, email: row.actorEmail }
    : row.actorEmail
      ? { id: null, nome: row.actorEmail, email: row.actorEmail }
      : null,
  acao: row.action,
  resumo: row.summary,
  area: row.area,
  area_nome: areaLabel(row.area),
  entidade: row.entity,
  entidade_id: row.entityId,
  resultado: row.outcome,
  status: row.statusCode,
  ip: row.ip,
});

export const getOptions: RequestHandler = async (_req, res, next) => {
  try {
    const { people, areas } = await auditService.options();
    res.json({
      tipos: AUDIT_KINDS.map((k) => ({ id: k.id, nome: k.label })),
      resultados: AUDIT_OUTCOMES.map((o) => ({ id: o.id, nome: o.label })),
      areas: areas
        .map((id) => ({ id, nome: areaLabel(id) ?? id }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      pessoas: people
        .map((p) => ({ id: p.id, nome: p.name, email: p.email }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    });
  } catch (error) {
    next(error);
  }
};

export const getEvents: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as EventsQuery;
    const { rows, names, total } = await auditService.list(query);
    res.json({
      eventos: rows.map((row) => toEvent(row, names)),
      total,
      pagina: query.pagina,
      por_pagina: query.por_pagina,
    });
  } catch (error) {
    next(error);
  }
};

export const getExport: RequestHandler = async (req, res, next) => {
  try {
    const { rows, names, total, truncated } = await auditService.export(
      req.query as unknown as ExportQuery,
    );
    res.json({
      eventos: rows.map((row) => toEvent(row, names)),
      total,
      limite: EXPORT_LIMIT,
      truncado: truncated,
    });
  } catch (error) {
    next(error);
  }
};
