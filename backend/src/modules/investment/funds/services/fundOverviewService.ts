import type { AsOf } from '@shared/database/bitemporal';
import { adjustQuota, periodReturn } from '@shared/domain/quotaEvents';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/fundOverviewRepository';
import { carrierClassId, classStructure } from '../utils/classStructure';
import { markNewProvisions, plIdentity } from '../utils/dayPortfolio';
import {
  computeComposition,
  computeMaturities,
  FUND_ANALYSIS_VERSION,
  type AnalysisLine,
} from '../utils/fundAnalysis';
import { evolutionPoints, payoutSummary } from '../utils/fundEvolution';
import { daysBehind, fundTotal, type ClassPosition } from '../utils/fundSummary';

/** A fonte cuja carteira é a do administrador (oficial). */
const OFFICIAL_SOURCES = ['xml_anbima'];

const matches = (fund: repository.FundRow, search: string | undefined): boolean => {
  if (!search) return true;
  const term = search.toLowerCase();
  const digits = search.replace(/\D/g, '');
  return (
    fund.name.toLowerCase().includes(term) || (digits.length >= 3 && fund.cnpj.includes(digits))
  );
};

async function overview(rows: repository.FundRow[], date: string, asOf: AsOf) {
  const classIds = rows.flatMap((fund) => fund.classes.map((c) => c.id));
  const [latest, official, books] = await Promise.all([
    repository.latestPositions(classIds, date, asOf.knownAt),
    repository.latestPositions(classIds, date, asOf.knownAt, OFFICIAL_SOURCES),
    repository.books(classIds, date),
  ]);
  return rows.map((fund) => {
    // Classe encerrada sem carteira não pesa no total; a que ainda existe pesa.
    const classes = fund.classes
      .filter((c) => !c.closed || latest.has(c.id))
      .map((c) => {
        const position = latest.get(c.id) ?? null;
        return {
          ...c,
          latest: position,
          daysBehind: position ? daysBehind(position.date, date) : null,
          official: official.get(c.id) ?? null,
          book: books.get(c.id) ?? null,
        };
      });
    return {
      ...fund,
      classes,
      total: fundTotal(classes.filter((c) => !c.closed).map((c) => c.latest)),
    };
  });
}

export const fundOverviewService = {
  async list(params: { date: string; asOf: AsOf; search?: string }) {
    const rows = (await repository.funds(params.asOf)).filter((f) => matches(f, params.search));
    return overview(rows, params.date, params.asOf);
  },

  /** Um fundo, com as últimas carteiras de cada classe (o histórico curto). */
  async detail(params: { fundId: string; date: string; asOf: AsOf; history: number }) {
    const [fund] = await overview(
      await repository.funds(params.asOf, params.fundId),
      params.date,
      params.asOf,
    );
    if (!fund) {
      throw new AppError('Fundo não encontrado nesta data.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    const history = new Map<string, ClassPosition[]>();
    for (const c of fund.classes) {
      history.set(
        c.id,
        await repository.recentPositions(c.id, params.date, params.asOf.knownAt, params.history),
      );
    }
    const lines = await repository.lineCounts(
      fund.classes.flatMap((c) => (c.latest ? [c.latest.positionId] : [])),
    );
    const structureInput = fund.classes.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      closed: c.closed,
      position: c.latest,
      lines: c.latest ? (lines.get(c.latest.positionId) ?? 0) : 0,
    }));
    return {
      fund,
      history,
      lines,
      carrierId: carrierClassId(structureInput),
      structure: classStructure(structureInput),
    };
  },

  /**
   * A evolução do PL e da cota de cada classe até o dia (Panorama do fundo), com os pagamentos
   * ao cotista do período. A classe encerrada só entra se teve carteira.
   */
  async evolution(params: { fundId: string; date: string; asOf: AsOf }) {
    const [fund] = await repository.funds(params.asOf, params.fundId);
    if (!fund) {
      throw new AppError('Fundo não encontrado nesta data.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    const events = await repository.quotaEvents(
      fund.classes.map((c) => c.id),
      params.asOf.knownAt,
    );
    const classes = [];
    for (const c of fund.classes) {
      const series = await repository.quotaSeries(c.id, {
        upTo: params.date,
        knownAt: params.asOf.knownAt,
      });
      if (c.closed && series.length === 0) continue;
      const classEvents = (events.get(c.id) ?? []).filter((e) => e.date <= params.date);
      classes.push({
        ...c,
        points: evolutionPoints(series, params.date),
        payouts: payoutSummary(classEvents, series, params.date),
        // O retorno da série inteira, sobre a cota ajustada (métrica retorno_ajustado_por_eventos).
        accumulatedReturn: periodReturn(adjustQuota(series, classEvents).series),
      });
    }
    return { fund, classes };
  },

  /**
   * A Análise de uma classe (pacote pagina-fundo): a Composição e os Vencimentos da última
   * carteira até o dia. O segmento e o emissor vêm do cadastro quando o ativo tem instrumento;
   * senão, do arquivo.
   */
  async analysis(params: { fundId: string; classId: string; date: string; asOf: AsOf }) {
    const [fund] = await repository.funds(params.asOf, params.fundId);
    const klass = fund?.classes.find((c) => c.id === params.classId);
    if (!fund || !klass) {
      throw new AppError('Classe não encontrada neste fundo nesta data.', 404, {
        code: 'CLASSE_NAO_ENCONTRADA',
      });
    }
    const position =
      (await repository.latestPositions([klass.id], params.date, params.asOf.knownAt)).get(
        klass.id,
      ) ?? null;
    if (!position) return { fund, klass, position: null, analysis: null };
    const content = await repository.positionContent(position.positionId);
    const instruments = await repository.instrumentInfos(content.lines.map((l) => l.instrumentId));
    const issuerOf = (l: (typeof content.lines)[number]) =>
      (l.instrumentId ? instruments.get(l.instrumentId)?.issuerCnpj : null) ?? l.issuerCnpj;
    const names = await repository.issuerNames(content.lines.map(issuerOf));
    const lines: AnalysisLine[] = content.lines.map((l) => {
      const issuer = issuerOf(l);
      return {
        ...l,
        category: l.instrumentId ? (instruments.get(l.instrumentId)?.category ?? null) : null,
        issuerCnpj: issuer,
        issuerLabel: issuer ? (names.get(issuer) ?? null) : null,
      };
    });
    // O tipo do cadastro vale sobre o do arquivo (§24).
    const fundTypeCode = fund.anbimaTypeCode ?? content.fundTypeCode;
    return {
      fund,
      klass,
      position,
      analysis: {
        version: FUND_ANALYSIS_VERSION,
        lineCount: lines.length,
        composition: computeComposition(lines, position.netAssets, fundTypeCode),
        maturities: computeMaturities(lines, content.provisions, position.date),
      },
    };
  },

  /**
   * A carteira do dia (aba Carteira): os totais, a identidade do PL e as provisões, com as
   * novas em relação à carteira anterior da classe. A carteira tem de ser do fundo.
   */
  async dayPortfolio(params: { fundId: string; positionId: string; knownAt: Date }) {
    const header = await repository.positionHeader(params.positionId);
    if (!header || header.fundId !== params.fundId) {
      throw new AppError('Carteira não encontrada neste fundo.', 404, {
        code: 'CARTEIRA_NAO_ENCONTRADA',
      });
    }
    const previous = header.classId
      ? await repository.previousPosition(header.classId, header.date, params.knownAt)
      : null;
    const [current, before] = await Promise.all([
      repository.positionContent(header.id),
      previous ? repository.positionContent(previous.id) : Promise.resolve(null),
    ]);
    return {
      header,
      previous,
      lines: current.lines,
      identity: plIdentity(header),
      provisions: markNewProvisions(current.provisions, before ? before.provisions : null),
    };
  },
};
