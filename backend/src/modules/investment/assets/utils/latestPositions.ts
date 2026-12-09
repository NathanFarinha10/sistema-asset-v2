/**
 * A carteira vigente de cada classe numa data (a mais recente em ou antes dela), para a série da
 * exposição por classe de ativo. As carteiras vêm da mais nova para a mais antiga; no mesmo dia e
 * classe vale a primeira da lista (a conhecida por último), como na exposição do dia.
 */
export function latestPositionIdsAt(
  positions: { id: string; classId: string; date: string }[],
  date: string,
): string[] {
  const chosen = new Map<string, string>();
  for (const p of positions) {
    if (p.date > date || chosen.has(p.classId)) continue;
    chosen.set(p.classId, p.id);
  }
  return [...chosen.values()];
}
