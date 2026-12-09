import { assetClassInputs } from '@shared/database/assetClassInputs';
import type { AsOf } from '@shared/database/bitemporal';
import { monthFees, type DayCountBase } from '@shared/domain/feeEngine';
import { matchLine } from '@shared/domain/identity';
import { adjustQuota, periodReturn } from '@shared/domain/quotaEvents';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/fundOverviewRepository';
import { carrierClassId, classStructure } from '../utils/classStructure';
import {
  assetClassesOfLines,
  groupProvisions,
  markNewProvisions,
  plIdentity,
  plVariationPct,
} from '../utils/dayPortfolio';
import { conferFees, FEE_CONFERENCE_VERSION } from '../utils/feeConference';
import {
  computeComposition,
  computeMaturities,
  FUND_ANALYSIS_VERSION,
  type AnalysisLine,
} from '../utils/fundAnalysis';
import { evolutionPoints, payoutSummary } from '../utils/fundEvolution';
import { daysBehind, fundTotal, type ClassPosition } from '../utils/fundSummary';
import { comparePortfolios } from '../utils/portfolioComparison';
import { DIFFERENCES_VERSION, groupDifferences } from '../utils/quantityDifferences';

/**
 * Reconhece, pelo cadastro de hoje, a cota de fundo que o XML mandou com ISIN de preenchimento
 * (`BR0000000000`): o CNPJ do fundo investido identifica o papel quando o cadastro tem uma cota só
 * dele. Nada é gravado; só a leitura passa a saber de quem é a linha (a mesma regra da ingestão,
 * em `shared/domain/identity`). Com várias classes no mesmo CNPJ, a linha segue sem instrumento.
 */
async function withQuotaInstruments<
  L extends {
    instrumentId: string | null;
    block: string;
    isin: string | null;
    code: string | null;
    description: string;
    issuerCnpj: string | null;
  },
>(lines: L[]): Promise<L[]> {
  const open = lines.filter((l) => l.instrumentId === null && l.block === 'cotas' && l.issuerCnpj);
  if (open.length === 0) return lines;
  const quotasByCnpj = await repository.quotasByCnpj(open.map((l) => l.issuerCnpj as string));
  const index = { owners: new Map(), isinsOf: new Map(), quotasByCnpj };
  return lines.map((line) => {
    if (!open.includes(line)) return line;
    const match = matchLine(
      {
        source: 'xml_anbima',
        assetClass: 'cotas',
        description: line.description,
        isin: line.isin,
        code: line.code,
        issuerCnpj: line.issuerCnpj,
      },
      index,
      new Set(),
    );
    return match.status === 'matched' ? { ...line, instrumentId: match.instrumentId } : line;
  });
}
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
    const provisions = markNewProvisions(current.provisions, before ? before.provisions : null);
    const lines = await withQuotaInstruments(current.lines);
    const instrumentIds = [
      ...new Set(lines.flatMap((l) => (l.instrumentId ? [l.instrumentId] : []))),
    ];
    const [categories, classInputs] = await Promise.all([
      repository.instrumentCategories(instrumentIds),
      assetClassInputs(),
    ]);
    return {
      header,
      previous,
      plVariation: plVariationPct(header.netAssets, previous ? previous.netAssets : null),
      lines,
      assetClasses: assetClassesOfLines(lines, categories, classInputs),
      identity: plIdentity(header),
      provisions,
      provisionGroups: groupProvisions(provisions),
    };
  },

  /**
   * A comparação da carteira com a anterior da mesma classe (pacote taxas-provisoes-extrato,
   * "Comparação D-1"). Pura: só compara linhas, nunca deduz operação.
   */
  async comparison(params: { fundId: string; positionId: string; knownAt: Date }) {
    const header = await repository.positionHeader(params.positionId);
    if (!header || header.fundId !== params.fundId) {
      throw new AppError('Carteira não encontrada neste fundo.', 404, {
        code: 'CARTEIRA_NAO_ENCONTRADA',
      });
    }
    const previous = header.classId
      ? await repository.previousPosition(header.classId, header.date, params.knownAt)
      : null;
    if (!previous) return { header, previous: null, comparison: null };
    const [current, before] = await Promise.all([
      repository.positionContent(header.id),
      repository.positionContent(previous.id),
    ]);
    const [currentLines, previousLines] = await Promise.all([
      withQuotaInstruments(current.lines),
      withQuotaInstruments(before.lines),
    ]);
    const toLine = (l: (typeof current.lines)[number]) => ({
      order: l.order,
      instrumentId: l.instrumentId,
      description: l.description,
      block: l.block,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      marketValue: l.marketValue,
    });
    return {
      header,
      previous,
      comparison: comparePortfolios(currentLines.map(toLine), previousLines.map(toLine)),
    };
  },

  /**
   * As taxas de administração e gestão apropriadas na competência da classe, e a taxa implícita
   * em cada código de provisão de débito do último XML do mês, ao lado da cadastrada. O motor é
   * `@shared/domain/feeEngine`; aqui só se juntam as entradas.
   */
  async classFees(params: {
    fundId: string;
    classId: string;
    month: string;
    base: DayCountBase;
    knownAt: Date;
    today: string;
  }) {
    if (!(await repository.classBelongsToFund(params.classId, params.fundId))) {
      throw new AppError('Classe não encontrada neste fundo.', 404, {
        code: 'CLASSE_NAO_ENCONTRADA',
      });
    }
    const [year, monthNumber] = params.month.split('-').map(Number);
    const monthStart = `${params.month}-01`;
    const monthEnd = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
    // O PL do fechamento do mês anterior é a base do primeiro dia (regra 8): busca desde o 1º do
    // mês passado.
    const from = new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 10);
    const validAt = params.today < monthEnd ? params.today : monthEnd;
    const asOf: AsOf = { validAt: new Date(`${validAt}T00:00:00.000Z`), knownAt: params.knownAt };

    const [fees, series, xml] = await Promise.all([
      repository.classFees(params.classId, params.fundId, asOf),
      repository.classNetAssetsByDay(params.classId, from, monthEnd, params.knownAt),
      repository.lastXmlPositionOfMonth(params.classId, monthStart, monthEnd, params.knownAt),
    ]);
    const result = monthFees(series, params.month, {
      administrationPct: fees.administrationPct,
      managementPct: fees.managementPct,
      base: params.base,
    });
    const registeredPct =
      fees.administrationPct === null && fees.managementPct === null
        ? null
        : (fees.administrationPct ?? 0) + (fees.managementPct ?? 0);

    // As provisões de débito do último XML do mês, somadas por código (a taxa é a pagar).
    const debits = new Map<string, number>();
    for (const p of xml?.provisions ?? []) {
      if (p.direction !== 'D') continue;
      const key = p.code ?? '';
      debits.set(key, (debits.get(key) ?? 0) + p.value);
    }
    const conference = xml
      ? conferFees(
          [...debits].map(([code, value]) => ({ code: code || null, value })),
          result.days,
          xml.date,
          params.base,
          registeredPct,
        ).sort((a, b) => b.value - a.value)
      : [];

    return {
      month: params.month,
      base: params.base,
      fees,
      registeredPct,
      result,
      xmlDate: xml?.date ?? null,
      conference,
      conferenceVersion: FEE_CONFERENCE_VERSION,
    };
  },

  /**
   * As diferenças de quantidade entre carteiras vizinhas da classe num mês. Cada carteira do mês
   * é comparada com a anterior que existe; o que mudou de quantidade vira uma linha. Não são
   * operações: servem para investigar o que não tem boleta nem evento.
   */
  async classDifferences(params: {
    fundId: string;
    classId: string;
    month: string;
    knownAt: Date;
  }) {
    if (!(await repository.classBelongsToFund(params.classId, params.fundId))) {
      throw new AppError('Classe não encontrada neste fundo.', 404, {
        code: 'CLASSE_NAO_ENCONTRADA',
      });
    }
    const [year, monthNumber] = params.month.split('-').map(Number);
    const from = `${params.month}-01`;
    const to = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
    const positions = await repository.classPositionsOfPeriod(
      params.classId,
      from,
      to,
      params.knownAt,
    );

    const contents = new Map<string, Awaited<ReturnType<typeof repository.positionContent>>>();
    const contentOf = async (id: string) => {
      const found = contents.get(id);
      if (found) return found;
      const content = await repository.positionContent(id);
      const lines = await withQuotaInstruments(content.lines);
      const resolved = { ...content, lines };
      contents.set(id, resolved);
      return resolved;
    };
    const toLine = (l: Awaited<ReturnType<typeof contentOf>>['lines'][number]) => ({
      order: l.order,
      instrumentId: l.instrumentId,
      description: l.description,
      block: l.block,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      marketValue: l.marketValue,
    });

    const pairs: {
      date: string;
      previousDate: string;
      rows: ReturnType<typeof comparePortfolios>['rows'];
    }[] = [];
    for (let i = 1; i < positions.length; i += 1) {
      const [current, previous] = await Promise.all([
        contentOf(positions[i].id),
        contentOf(positions[i - 1].id),
      ]);
      pairs.push({
        date: positions[i].date,
        previousDate: positions[i - 1].date,
        rows: comparePortfolios(current.lines.map(toLine), previous.lines.map(toLine)).rows,
      });
    }
    return { month: params.month, version: DIFFERENCES_VERSION, groups: groupDifferences(pairs) };
  },
};
