import { setExtraHolidays } from '@shared/domain/calendar';

import { prisma } from './prisma';

/**
 * Carrega no calendário de dias úteis os feriados lançados na praça nacional
 * (`calendar_holidays`). Roda na subida do servidor, nos scripts que contam prazo e depois de
 * cada lançamento ou retirada.
 */
export async function loadExtraHolidays(): Promise<number> {
  const rows = await prisma.calendarHoliday.findMany({
    where: { calendar: 'nacional', withdrawnAt: null },
    select: { date: true },
  });
  setExtraHolidays(rows.map((r) => r.date.toISOString().slice(0, 10)));
  return rows.length;
}
