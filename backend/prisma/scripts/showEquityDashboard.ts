/**
 * Mostra os números do dashboard do Real Estate Equity a partir do que o banco sabe (só leitura):
 * serve para conferir a carga contra o pacote real-estate-equity (TIR agregada de 13,5%, MOIC de
 * 1,33x, capital consolidado de R$ 261,3 mi).
 *
 * Uso (com o banco no ar):
 *   npm run investment:show-equity-dashboard -- 2026-11-24
 *   npm run investment:show-equity-dashboard -- 2026-11-24 2026-11-24T12:00:00Z   # como sabíamos em
 */
import { prisma } from '../../src/shared/database/prisma';
import { equityReadService } from '../../src/modules/investment/real-estate-equity/services/equityReadService';

const pct = (v: number | null) => (v === null ? '—' : `${(v * 100).toFixed(2)}%`);
const brl = (v: number | null) =>
  v === null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const ratio = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)}x`);

async function main(): Promise<void> {
  const [asOf, knownAt] = process.argv.slice(2);
  if (!asOf) throw new Error('Uso: <data de referência AAAA-MM-DD> [conhecido em]');
  const view = await equityReadService.dashboard(asOf, knownAt ? new Date(knownAt) : new Date());
  const d = view.dashboard;
  const p = d.portfolio;
  console.log(
    `${d.count} projetos (${d.delivered} entregues), VGV ${brl(d.totalVgv)}, ${d.totalUnits} unidades em ${d.projectsWithUnits}.`,
  );
  console.log(
    `Aportado ${brl(p.paidIn)} · distribuído ${brl(p.distributions)} · NAV ${brl(p.nav)} (capital modelado e NAV a 100% do projeto).`,
  );
  console.log(
    `DPI ${ratio(p.dpi)} · RVPI ${ratio(p.rvpi)} · MOIC ${ratio(p.moic)} · TIR agregada ${pct(p.pooledIrr)}`,
  );
  const c = d.consolidated;
  console.log(
    `Consolidado (${c.start} a ${c.end}): resultado ${brl(c.totalAfter)}, capital exigido ${brl(c.peakExposureAfter)} em ${c.peakExposureMonthAfter}, payback ${c.breakevenMonthAfter}, TIR ${pct(c.irrAfter)}.`,
  );
  for (const v of d.byVintage) {
    console.log(
      `  safra ${v.vintage}: ${v.count} projetos, capital ${brl(v.paidIn)}, TVPI ${ratio(v.tvpi)}, TIR ${pct(v.irr)}`,
    );
  }
  if (d.projectsWithoutFlow.length > 0) {
    console.log(`Sem fluxo importado: ${d.projectsWithoutFlow.join(', ')}.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
