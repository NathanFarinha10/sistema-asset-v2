import { fundIdsInScope } from '@shared/database/managerScope';
import { businessDaysBetween, dayInSaoPaulo, monthEndDates } from '@shared/domain/calendar';
import { fundAllowed, filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import {
  PROFILE_LABELS,
  PROFILES,
  profileOfType,
  type Profile,
} from '@shared/domain/compliance/policy';

import * as repository from '../repositories/houseRepository';
import { aumEvolution, fundConcentration, managerGrowth } from '../utils/aumEvolution';
import {
  aumChange,
  bucketize,
  byFund,
  fundManagers,
  grossAumAt,
  latestByClass,
  MANAGER_NOT_INFORMED,
  MANAGER_NOT_INFORMED_LABEL,
  managementRevenue,
  managerOptions,
} from '../utils/bigNumbers';
import { captureTotals, isCondominium, monthlyCapture } from '@shared/domain/capitalFlows';

/**
 * Big Numbers da gestora (Dashboard Geral › Visão da gestora; pacote dashboard-geral). Os
 * cálculos moram nos motores de `utils/bigNumbers.ts`; aqui se lê, filtra pela gestora e monta.
 */

/** Acima disto, em dias úteis, a subclasse entra no AUM com aviso de carteira parada. */
export const STALE_AFTER_BUSINESS_DAYS = 5;

const shiftDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

const twelveMonthsFrom = (date: string): string => {
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 11);
  return d.toISOString().slice(0, 10);
};

/**
 * As entradas do quadro já no escopo por gestora: só as carteiras e o cadastro dos fundos das
 * gestoras da pessoa (quem vê todas, vê tudo). Todo total que sai daqui (AUM, captação, taxas,
 * concentração, datas) soma só esses fundos.
 */
async function scopedInputs(knownAt: Date, scope: ManagerScope) {
  const [allPoints, allRegistry, allowed] = await Promise.all([
    repository.points(knownAt),
    repository.registry(),
    fundIdsInScope(scope),
  ]);
  return {
    points: filterByFund(allPoints, allowed, (p) => p.fundId),
    registry: new Map([...allRegistry].filter(([fundId]) => fundAllowed(allowed, fundId))),
  };
}

export const houseService = {
  async overview(params: { date?: string; knownAt: Date; manager?: string; scope: ManagerScope }) {
    const { points, registry } = await scopedInputs(params.knownAt, params.scope);
    if (points.length === 0) return null;

    // A régua de datas vem da base inteira: trocar de gestora não muda as datas.
    const dates = points.map((p) => p.date).sort();
    const minDate = dates[0];
    const maxDate = dates[dates.length - 1];
    // A data é a pedida ou, sem ela, a de hoje, mesmo com as carteiras atrasadas: cada subclasse
    // entra com a carteira mais recente até o dia (pedido do usuário de 16/11/2026). Antes da
    // primeira carteira, vale a primeira.
    const requested = params.date ?? dayInSaoPaulo(new Date());
    const asOf = requested < minDate ? minDate : requested;

    const managers = fundManagers(
      points,
      new Map(
        [...registry].map(([fundId, r]) => [
          fundId,
          { managerCnpj: r.managerCnpj, managerName: r.managerName },
        ]),
      ),
    );
    const fundName = (fundId: string) => registry.get(fundId)?.name ?? fundId;
    const options = managerOptions(
      latestByClass(points, asOf).map((p) => ({
        fundId: p.fundId,
        fundName: fundName(p.fundId),
        netAssets: p.netAssets,
      })),
      managers,
    );

    const kept = params.manager
      ? points.filter((p) => managers.get(p.fundId)?.key === params.manager)
      : points;
    const allVigentes = latestByClass(kept, asOf);
    const classNames = await repository.classNames(allVigentes.map((v) => v.classId));
    // A subclasse encerrada no cadastro até a data sai da lista e da janela (o PL dela é zero; no
    // sistema anterior as Seniores I a IV esticavam a janela até 2025, armadilha 3).
    const vigentes = allVigentes.filter((v) => {
      const closed = classNames.get(v.classId)?.closedOn;
      return !closed || closed > asOf;
    });

    // O tipo: o cadastro, depois a carteira do dia, depois qualquer carteira do fundo (regra 11).
    const anyType = new Map<string, string>();
    for (const p of [...kept].reverse()) {
      if (p.fundTypeCode && !anyType.has(p.fundId)) anyType.set(p.fundId, p.fundTypeCode);
    }
    const typeOf = (p: repository.HousePoint) =>
      registry.get(p.fundId)?.typeCode ?? p.fundTypeCode ?? anyType.get(p.fundId) ?? null;

    // A variação da cota desde a carteira anterior da mesma fonte, por subclasse.
    const previousSameSource = (v: repository.HousePoint) =>
      kept
        .filter((p) => p.classId === v.classId && p.source === v.source && p.date < v.date)
        .sort((a, b) => b.date.localeCompare(a.date))[0];
    const variations = vigentes
      .map((v) => {
        const previous = previousSameSource(v);
        const change =
          previous?.quotaValue && v.quotaValue ? v.quotaValue / previous.quotaValue - 1 : null;
        return { v, previous, change };
      })
      .filter((x) => x.change !== null)
      .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0))
      .slice(0, 5);

    // O tipo do gráfico é o perfil do fundo, o mesmo do Enquadramento: o configurado, ou o
    // sugerido pelo tipo ANBIMA. Assim os FIIs (1353 e 374) somam juntos e o FIAGRO, que divide
    // o 374 com o FII, fica separado pela configuração (pedido do usuário de 16/11/2026).
    const profileOf = (p: repository.HousePoint): Profile => {
      const configured = registry.get(p.fundId)?.profile;
      return configured && (PROFILES as readonly string[]).includes(configured)
        ? (configured as Profile)
        : profileOfType(typeOf(p));
    };

    // O administrador: o do cadastro, depois o da carteira (a memória de cálculo vem sem ele).
    const adminOf = (p: repository.HousePoint) => {
      const r = registry.get(p.fundId);
      return r?.administratorCnpj || r?.administratorName
        ? { cnpj: r.administratorCnpj, name: r.administratorName }
        : { cnpj: p.administratorCnpj, name: p.administratorName };
    };
    // Pelo CNPJ (o BTG e a Vórtx chegam com dois nomes); o rótulo é o mais longo.
    const adminNames = new Map<string, string>();
    for (const admin of [
      ...kept.map((p) => ({ cnpj: p.administratorCnpj, name: p.administratorName })),
      ...[...registry.values()].map((r) => ({
        cnpj: r.administratorCnpj,
        name: r.administratorName,
      })),
    ]) {
      if (!admin.cnpj || !admin.name) continue;
      const current = adminNames.get(admin.cnpj);
      if (!current || admin.name.length > current.length) adminNames.set(admin.cnpj, admin.name);
    }

    const aum = vigentes.reduce((s, p) => s + p.netAssets, 0);
    const windowDates = vigentes.map((v) => v.date).sort();
    const fundIds = [...new Set(vigentes.map((v) => v.fundId))];

    // A captação é a registrada nos fundos (Carteira › Movimentações), nunca deduzida do PL nem da
    // variação de cotas (pedido do usuário de 26/11/2026). Só entram os fundos do quadro.
    const flowFrom = twelveMonthsFrom(asOf);
    const inScope = new Set(fundIds);
    const registered = (await repository.capturedFlows(flowFrom, asOf)).filter((f) =>
      inScope.has(f.fundId),
    );
    const flows = monthlyCapture(registered, flowFrom, asOf);
    const withEntries = new Set(registered.map((f) => f.fundId));
    const condominiumOf = (fundId: string) => registry.get(fundId)?.condominium ?? null;

    const classLines = vigentes
      .map((v) => {
        const age = businessDaysBetween(v.date, asOf);
        return {
          fundId: v.fundId,
          fundName: fundName(v.fundId),
          classId: v.classId,
          className: classNames.get(v.classId)?.name ?? null,
          date: v.date,
          source: v.source,
          netAssets: v.netAssets,
          businessDaysOld: age,
          stale: age > STALE_AFTER_BUSINESS_DAYS,
          manager: managers.get(v.fundId) ?? null,
        };
      })
      .sort((a, b) => b.netAssets - a.netAssets);

    return {
      asOf,
      minDate,
      maxDate,
      manager: params.manager ?? null,
      managers: options,
      aum,
      fundCount: fundIds.length,
      classCount: vigentes.length,
      window: { from: windowDates[0] ?? null, to: windowDates[windowDates.length - 1] ?? null },
      comparisons: {
        days30: aumChange(aum, grossAumAt(kept, shiftDays(asOf, 30), minDate)),
        yearEnd: aumChange(aum, grossAumAt(kept, `${Number(asOf.slice(0, 4)) - 1}-12-31`, minDate)),
        months12: aumChange(aum, grossAumAt(kept, shiftDays(asOf, 365), minDate)),
      },
      byManager: bucketize(
        vigentes.map((v) => {
          const m = managers.get(v.fundId);
          return {
            key: m?.key ?? 'nao_informada',
            label: m?.label ?? 'Gestora não informada',
            value: v.netAssets,
          };
        }),
      ),
      byType: bucketize(
        vigentes.map((v) => {
          const profile = profileOf(v);
          return { key: profile, label: PROFILE_LABELS[profile], value: v.netAssets };
        }),
      ),
      byAdministrator: bucketize(
        vigentes.map((v) => {
          const admin = adminOf(v);
          return {
            key: admin.cnpj ?? admin.name ?? '—',
            label: admin.cnpj
              ? (adminNames.get(admin.cnpj) ?? admin.cnpj)
              : (admin.name ?? 'Sem administrador no cadastro'),
            value: v.netAssets,
          };
        }),
      ),
      revenue: managementRevenue(
        vigentes.map((v) => ({
          netAssets: v.netAssets,
          feePct: registry.get(v.fundId)?.managementFeePct ?? null,
        })),
      ),
      flows,
      flowsTotal: captureTotals(flows),
      captureCoverage: {
        funds: fundIds.length,
        withEntries: withEntries.size,
        open: fundIds.filter((id) => condominiumOf(id) === 'aberto').length,
        closed: fundIds.filter((id) => condominiumOf(id) === 'fechado').length,
        unclassified: fundIds.filter((id) => !isCondominium(condominiumOf(id))).length,
      },
      classes: classLines,
      funds: byFund(classLines),
      concentration: fundConcentration(byFund(classLines)),
      variations: variations.map(({ v, previous, change }) => ({
        fundId: v.fundId,
        fundName: fundName(v.fundId),
        classId: v.classId,
        className: classNames.get(v.classId)?.name ?? null,
        from: previous?.date ?? null,
        to: v.date,
        change: change ?? 0,
      })),
    };
  },

  /**
   * A evolução do AUM bruto mês a mês até a data (a casa ou uma gestora), no total e por gestora, e
   * o crescimento de cada gestora em 12 meses. Dado contínuo: Gestão › Gestoras e o Dashboard.
   */
  async evolution(params: { date?: string; knownAt: Date; manager?: string; scope: ManagerScope }) {
    const { points, registry } = await scopedInputs(params.knownAt, params.scope);
    if (points.length === 0) return null;

    const dates = points.map((p) => p.date).sort();
    const minDate = dates[0];
    const requested = params.date ?? dayInSaoPaulo(new Date());
    const asOf = requested < minDate ? minDate : requested;

    const managers = fundManagers(
      points,
      new Map(
        [...registry].map(([fundId, r]) => [
          fundId,
          { managerCnpj: r.managerCnpj, managerName: r.managerName },
        ]),
      ),
    );
    const keyOf = (fundId: string) => managers.get(fundId)?.key ?? MANAGER_NOT_INFORMED;
    const kept = params.manager ? points.filter((p) => keyOf(p.fundId) === params.manager) : points;

    const series = aumEvolution(kept, monthEndDates(minDate, asOf), keyOf).filter(
      (p) => p.aum !== null,
    );
    const [previous, current] = aumEvolution(kept, [shiftDays(asOf, 365), asOf], keyOf);
    const growth = managerGrowth(current, previous.aum === null ? null : previous);

    const labels = new Map<string, string>([[MANAGER_NOT_INFORMED, MANAGER_NOT_INFORMED_LABEL]]);
    for (const m of managers.values()) labels.set(m.key, m.label);
    const keys = new Set(series.flatMap((p) => [...p.byManager.keys()]));

    return {
      asOf,
      manager: params.manager ?? null,
      series,
      aum: current.aum,
      aumPreviousYear: previous.aum,
      managers: [...keys]
        .map((key) => {
          const g = growth.find((item) => item.key === key);
          return {
            key,
            label: labels.get(key) ?? key,
            aum: g?.current ?? 0,
            previous: g?.previous ?? null,
            pct: g?.pct ?? null,
          };
        })
        .sort((a, b) => b.aum - a.aum),
    };
  },
};
