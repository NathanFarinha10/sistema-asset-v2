import {
  distinctOptions,
  listEvents,
  userNames,
  type AuditFilters,
} from '../repositories/auditRepository';
import type { EventsQuery, ExportQuery } from '../schemas/auditSchemas';

/** O teto de linhas de uma exportação; passando dele, a resposta avisa que foi cortada. */
export const EXPORT_LIMIT = 5000;

const filtersOf = (q: ExportQuery | EventsQuery): AuditFilters => ({
  userId: q.pessoa_id,
  kind: q.tipo,
  outcome: q.resultado,
  area: q.area,
  entity: q.entidade,
  from: q.de,
  to: q.ate,
  search: q.busca,
});

async function withNames<T extends { userId: string | null }>(rows: T[]) {
  const names = await userNames([...new Set(rows.flatMap((r) => (r.userId ? [r.userId] : [])))]);
  return { rows, names };
}

export const auditService = {
  async list(query: EventsQuery) {
    const { rows, total } = await listEvents(
      filtersOf(query),
      (query.pagina - 1) * query.por_pagina,
      query.por_pagina,
    );
    return { ...(await withNames(rows)), total };
  },

  async export(query: ExportQuery) {
    const { rows, total } = await listEvents(filtersOf(query), 0, EXPORT_LIMIT);
    return { ...(await withNames(rows)), total, truncated: total > EXPORT_LIMIT };
  },

  async options() {
    const { users, areas } = await distinctOptions();
    const ids = users.flatMap((u) => (u.userId ? [u.userId] : []));
    const names = await userNames(ids);
    return {
      people: users.flatMap((u) =>
        u.userId
          ? [
              {
                id: u.userId,
                name: names.get(u.userId) ?? u.actorEmail ?? u.userId,
                email: u.actorEmail,
              },
            ]
          : [],
      ),
      areas: areas.flatMap((a) => (a.area ? [a.area] : [])),
    };
  },
};
