/**
 * Passa os dados já gravados para a divisão de áreas de 26/11/2026: as quatro áreas de equipe
 * (Análise, Monitoramento, Gestão e Backoffice), com as mesas como etiqueta. Mexe em quem ainda
 * guarda uma área antiga (`risco-compliance`, `comercial`, `mesa-*`):
 *
 * - itens de fila: a área nova pelo mapa (`reclassifyLegacyArea`), a mesa antiga como etiqueta e um
 *   evento "área alterada" no histórico (nada se apaga; os marcos da fila continuam);
 * - pessoas: o vínculo antigo fecha o período e abre o da área nova (se a pessoa ainda não a tem);
 * - recorrências, séries da agenda e solicitações: a área nova, e a mesa antiga como etiqueta onde
 *   há (recorrências).
 *
 * A etiqueta só entra se a mesa existe na organização (unidade `mesa`). Idempotente: depois de
 * aplicar, não há mais o que mudar.
 *
 * Uso (com o banco no ar):
 *   npm run task:reclassify-areas            # simula
 *   npm run task:reclassify-areas -- --aplicar
 */
import { prisma } from '../../src/shared/database/prisma';
import { isValidArea, legacyAreaDesk, reclassifyLegacyArea } from '../../src/shared/domain/areas';

const NOTE = 'Reclassificado na divisão de áreas de 26/11/2026.';

interface Counter {
  moved: number;
  unmapped: number;
}

function plan(area: string, origin: string | null, knownDesks: Set<string>) {
  const next = reclassifyLegacyArea(area, origin);
  const desk = legacyAreaDesk(area);
  return { next, desk: desk && knownDesks.has(desk) ? desk : null };
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--aplicar');
  const now = new Date();
  const knownDesks = new Set(
    (await prisma.orgUnit.findMany({ where: { kind: 'mesa' }, select: { slug: true } })).map(
      (unit) => unit.slug,
    ),
  );
  const verb = apply ? '+' : '~';

  // ---- itens de fila ----
  const items = await prisma.queueItem.findMany({
    where: { areaSlug: { not: null } },
    select: { id: true, origin: true, areaSlug: true, deskSlugs: true, status: true },
  });
  const itemTotals: Counter = { moved: 0, unmapped: 0 };
  const byRoute = new Map<string, number>();
  for (const item of items) {
    const area = item.areaSlug;
    if (!area || isValidArea(area)) continue;
    const { next, desk } = plan(area, item.origin, knownDesks);
    if (!next) {
      itemTotals.unmapped += 1;
      console.log(`? item ${item.id}: área "${area}" sem destino; fica como está.`);
      continue;
    }
    const route = `${area} → ${next}${desk ? ` (+ mesa ${desk})` : ''}`;
    byRoute.set(route, (byRoute.get(route) ?? 0) + 1);
    itemTotals.moved += 1;
    if (!apply) continue;
    const deskSlugs =
      desk && !item.deskSlugs.includes(desk) ? [...item.deskSlugs, desk] : item.deskSlugs;
    await prisma.queueItem.update({
      where: { id: item.id },
      data: {
        areaSlug: next,
        deskSlugs,
        events: {
          create: { kind: 'area_alterada', fromValue: area, toValue: next, comment: NOTE, at: now },
        },
      },
    });
  }
  for (const [route, count] of [...byRoute].sort()) {
    console.log(`${verb} itens de fila: ${count} · ${route}`);
  }

  // ---- pessoas (vínculos vigentes) ----
  const memberships = await prisma.userArea.findMany({
    where: { leftAt: null },
    select: { id: true, userId: true, areaSlug: true, user: { select: { name: true } } },
  });
  const peopleTotals: Counter = { moved: 0, unmapped: 0 };
  for (const m of memberships) {
    if (isValidArea(m.areaSlug)) continue;
    const { next } = plan(m.areaSlug, null, knownDesks);
    if (!next) {
      peopleTotals.unmapped += 1;
      console.log(`? ${m.user.name}: área "${m.areaSlug}" sem destino; fica como está.`);
      continue;
    }
    const already = memberships.some((o) => o.userId === m.userId && o.areaSlug === next);
    console.log(
      `${verb} ${m.user.name}: ${m.areaSlug} → ${next}${already ? ' (já está nela; só sai da antiga)' : ''}`,
    );
    peopleTotals.moved += 1;
    if (!apply) continue;
    await prisma.$transaction(async (tx) => {
      await tx.userArea.update({ where: { id: m.id }, data: { leftAt: now, leftBy: null } });
      if (!already) {
        await tx.userArea.create({ data: { userId: m.userId, areaSlug: next, assignedAt: now } });
      }
    });
  }

  // ---- recorrências, séries da agenda e solicitações ----
  const recurrences = await prisma.taskRecurrence.findMany({
    where: { areaSlug: { not: null } },
    select: { id: true, areaSlug: true, deskSlugs: true },
  });
  let recurrencesMoved = 0;
  for (const r of recurrences) {
    if (!r.areaSlug || isValidArea(r.areaSlug)) continue;
    const { next, desk } = plan(r.areaSlug, 'pessoa', knownDesks);
    if (!next) continue;
    recurrencesMoved += 1;
    if (!apply) continue;
    const deskSlugs = desk && !r.deskSlugs.includes(desk) ? [...r.deskSlugs, desk] : r.deskSlugs;
    await prisma.taskRecurrence.update({
      where: { id: r.id },
      data: { areaSlug: next, deskSlugs },
    });
  }

  const series = await prisma.obligationSeries.findMany({ select: { id: true, areaSlug: true } });
  let seriesMoved = 0;
  for (const s of series) {
    if (isValidArea(s.areaSlug)) continue;
    const { next } = plan(s.areaSlug, 'agenda', knownDesks);
    if (!next) continue;
    seriesMoved += 1;
    if (apply)
      await prisma.obligationSeries.update({ where: { id: s.id }, data: { areaSlug: next } });
  }

  const requests = await prisma.serviceRequest.findMany({
    where: { areaSlug: { not: null } },
    select: { id: true, areaSlug: true },
  });
  let requestsMoved = 0;
  for (const r of requests) {
    if (!r.areaSlug || isValidArea(r.areaSlug)) continue;
    const { next } = plan(r.areaSlug, 'solicitacao', knownDesks);
    if (!next) continue;
    requestsMoved += 1;
    if (apply)
      await prisma.serviceRequest.update({ where: { id: r.id }, data: { areaSlug: next } });
  }

  console.log(
    `${verb} recorrências: ${recurrencesMoved} · séries da agenda: ${seriesMoved} · solicitações: ${requestsMoved}`,
  );
  console.log(
    `${apply ? 'Gravado' : 'Simulação'}: ${itemTotals.moved} item(ns), ${peopleTotals.moved} vínculo(s) de pessoa; ` +
      `${itemTotals.unmapped + peopleTotals.unmapped} sem destino.${apply ? '' : ' Nada foi gravado; use --aplicar.'}`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
