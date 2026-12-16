import { asOfFromDates } from '@shared/database/bitemporal';
import { fundIdsInScope } from '@shared/database/managerScope';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as context from '../repositories/equityContextRepository';
import * as repository from '../repositories/equityDataRepository';
import * as bookRepository from '../repositories/equityBookRepository';
import type { FlowRow } from '../utils/cashFlow';
import type { AppliedAdjustment } from '../utils/flowAdjustments';
import { buildEquityDashboard, type EquityDashboard, type EquityProject } from '../utils/dashboard';
import { buildOrganogram, type Organogram } from '../utils/organogram';
import {
  buildProjectDetail,
  DEFAULT_DISCOUNT_RATE_PCT,
  type ProjectDetail,
} from '../utils/projectDetail';

/**
 * A leitura do Real Estate Equity: monta o dashboard, a página do empreendimento e o organograma a
 * partir do que o sistema sabe. `asOf` é a data de referência dos números (onde o NAV entra como
 * valor terminal) e `knownAt`, quando o sistema sabia ("como sabíamos em"): reimportar uma
 * planilha nova não muda o que se via antes dela.
 */

export interface ParticipationValue {
  /** O instrumento que a carteira do administrador conta (a HDI, no topo da cadeia). */
  instrumentId: string;
  name: string;
  /** Soma da última carteira de cada subclasse que a detém, exposição própria. */
  value: number;
  /** A data mais antiga e a mais nova das carteiras somadas. */
  fromDate: string | null;
  toDate: string | null;
  holders: { fundId: string; fundName: string; date: string; value: number }[];
}

export interface EquityDashboardView {
  dashboard: EquityDashboard;
  /** O valor que a carteira conta do topo da cadeia, ao lado do NAV do Equity (outro número). */
  participation: ParticipationValue[];
}

async function loadProjects(knownAt: Date): Promise<EquityProject[]> {
  const list = await repository.projectsWithData(knownAt);
  const projects: EquityProject[] = [];
  for (const item of list) {
    const data = await repository.readProjectData(item.instrumentId, knownAt);
    projects.push({
      id: item.instrumentId,
      name: item.name,
      facts: data.facts,
      flowRows: data.flowRows,
      movements: data.movements,
      valuations: data.valuations,
      measurements: data.measurements,
    });
  }
  return projects;
}

export const equityReadService = {
  /**
   * O dashboard. Os números dos empreendimentos são do projeto inteiro (planilha), dado do
   * cadastro e aberto; o que a carteira conta por fundo (`participation`) só traz os fundos das
   * gestoras da pessoa quando há `scope`.
   */
  async dashboard(
    asOf: string,
    knownAt = new Date(),
    scope?: ManagerScope,
  ): Promise<EquityDashboardView> {
    const projects = await loadProjects(knownAt);
    const dashboard = buildEquityDashboard(projects, asOf);

    // O topo da cadeia: o que a carteira conta dele é o valor "do fundo", e o NAV do Equity é o do
    // projeto inteiro. Os dois aparecem lado a lado, cada um com a origem.
    const view = asOfFromDates(asOf, undefined, knownAt);
    const ownership = await context.ownershipsAt({ validAt: view.validAt, knownAt });
    const names = await context.instrumentNames([
      ...ownership.keys(),
      ...[...ownership.values()].flatMap((list) =>
        list.flatMap((h) => (h.instrumentId ? [h.instrumentId] : [])),
      ),
    ]);
    const organogram = buildOrganogram(ownership, names, new Set());
    const rootIds = organogram.roots.map((r) => r.instrumentId);
    const allowed = scope ? await fundIdsInScope(scope) : null;
    const lines = filterByFund(
      (await context.participationLines(rootIds, asOf, knownAt)).filter((l) => l.latest),
      allowed,
      (l) => l.fundId,
    );
    const funds = await context.fundNames([...new Set(lines.map((l) => l.fundId))]);
    const participation: ParticipationValue[] = rootIds
      .map((id) => {
        const own = lines.filter((l) => l.instrumentId === id);
        const dates = own.map((l) => l.date).sort();
        return {
          instrumentId: id,
          name: names.get(id) ?? id,
          value: own.reduce((acc, l) => acc + l.value, 0),
          fromDate: dates[0] ?? null,
          toDate: dates[dates.length - 1] ?? null,
          holders: own.map((l) => ({
            fundId: l.fundId,
            fundName: funds.get(l.fundId) ?? l.fundId,
            date: l.date,
            value: l.value,
          })),
        };
      })
      .filter((p) => p.holders.length > 0);
    return { dashboard, participation };
  },

  async project(
    instrumentId: string,
    asOf: string,
    discountRatePct: number = DEFAULT_DISCOUNT_RATE_PCT,
    knownAt = new Date(),
  ): Promise<
    ProjectDetail & {
      owners: { name: string; instrumentId: string | null; pct: number | null }[];
      /** O fluxo já ajustado, uma linha por mês. */
      flowLines: FlowRow[];
      adjustments: (AppliedAdjustment & { recordedByName: string | null })[];
    }
  > {
    const data = await repository.readProjectData(instrumentId, knownAt);
    if (data.flowRows.length === 0 && data.facts === null) {
      throw new AppError('Empreendimento não encontrado no Real Estate Equity.', 404, {
        code: 'EMPREENDIMENTO_NAO_ENCONTRADO',
      });
    }
    const names = await context.instrumentNames([instrumentId]);
    const detail = buildProjectDetail(
      {
        id: instrumentId,
        name: names.get(instrumentId) ?? instrumentId,
        facts: data.facts,
        flowRows: data.flowRows,
        movements: data.movements,
        valuations: data.valuations,
        measurements: data.measurements,
      },
      asOf,
      discountRatePct,
    );

    // Quem detém o empreendimento (o quadro societário do Cadastro).
    const view = asOfFromDates(asOf, undefined, knownAt);
    const ownership = await context.ownershipsAt({ validAt: view.validAt, knownAt });
    const holders = ownership.get(instrumentId) ?? [];
    const holderNames = await context.instrumentNames(
      holders.flatMap((h) => (h.instrumentId ? [h.instrumentId] : [])),
    );
    const people = await bookRepository.userNames(
      data.adjustments.flatMap((a) => (a.recordedBy ? [a.recordedBy] : [])),
    );
    return {
      ...detail,
      flowLines: data.flowRows,
      adjustments: data.adjustments.map((a) => ({
        ...a,
        recordedByName: a.recordedBy ? (people.get(a.recordedBy) ?? null) : null,
      })),
      owners: holders.map((h) => ({
        instrumentId: h.instrumentId,
        name: h.instrumentId ? (holderNames.get(h.instrumentId) ?? '—') : (h.name ?? '—'),
        pct: h.pct,
      })),
    };
  },

  async organogram(asOf: string, knownAt = new Date()): Promise<Organogram> {
    const view = asOfFromDates(asOf, undefined, knownAt);
    const ownership = await context.ownershipsAt({ validAt: view.validAt, knownAt });
    const ids = new Set<string>();
    for (const [held, list] of ownership) {
      ids.add(held);
      for (const h of list) if (h.instrumentId) ids.add(h.instrumentId);
    }
    const names = await context.instrumentNames([...ids]);
    const projects = await repository.projectsWithData(knownAt);
    return buildOrganogram(ownership, names, new Set(projects.map((p) => p.instrumentId)));
  },

  /** Os empreendimentos com dado no Equity (o que dá para alocar num book). */
  async projectsWithFlow(knownAt = new Date()) {
    return repository.projectsWithData(knownAt);
  },

  /** Os dados de vários empreendimentos, para o book somar os fluxos. */
  async loadProjects(
    instrumentIds: readonly string[],
    knownAt = new Date(),
  ): Promise<EquityProject[]> {
    const wanted = new Set(instrumentIds);
    return (await loadProjects(knownAt)).filter((p) => wanted.has(p.id));
  },
};
