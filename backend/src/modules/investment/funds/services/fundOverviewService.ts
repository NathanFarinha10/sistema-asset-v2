import { assetClassInputs } from '@shared/database/assetClassInputs';
import type { AsOf } from '@shared/database/bitemporal';
import { fundIdsInScope } from '@shared/database/managerScope';
import { monthFees, type DayCountBase } from '@shared/domain/feeEngine';
import { matchLine } from '@shared/domain/identity';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { adjustQuota, periodReturn } from '@shared/domain/quotaEvents';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/fundOverviewRepository';
import { carrierClassId, classStructure } from '../utils/classStructure';
import { assetClassesOfLines, plIdentity, plVariationPct } from '../utils/dayPortfolio';
import {
  computeComposition,
  computeInsights,
  computeMaturities,
  FUND_ANALYSIS_VERSION,
  type AnalysisLine,
} from '../utils/fundAnalysis';
import { evolutionPoints, payoutSummary } from '../utils/fundEvolution';
import { daysBehind, fundTotal, type ClassPosition } from '../utils/fundSummary';
import { costOfLines, totalCostSummary, type LineCost } from '../utils/linesCost';
import { comparePortfolios } from '../utils/portfolioComparison';
import { compareProvisions } from '../utils/provisionComparison';
import { DIFFERENCES_VERSION, groupDifferences } from '../utils/quantityDifferences';

/** O último dia da competência (`AAAA-MM`), em ISO. */
const monthEnd = (month: string): string => {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
};

/**
 * O 1º dia do mês anterior à competência: o PL do fechamento do mês passado é a base do primeiro
 * dia útil (regra 8), então a busca de PL começa nele.
 */
const monthBefore = (month: string): string => {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 10);
};

/** As taxas valem como estavam no fim da competência, ou hoje, se ela ainda não acabou. */
const feeAsOf = (month: string, params: { today: string; knownAt: Date }): AsOf => {
  const end = monthEnd(month);
  const validAt = params.today < end ? params.today : end;
  return { validAt: new Date(`${validAt}T00:00:00.000Z`), knownAt: params.knownAt };
};

/** A subclasse é do fundo? Senão, 404. */
async function assertClassOfFund(classId: string, fundId: string): Promise<void> {
  if (!(await repository.classBelongsToFund(classId, fundId))) {
    throw new AppError('Subclasse não encontrada neste fundo.', 404, {
      code: 'CLASSE_NAO_ENCONTRADA',
    });
  }
}

/**
 * Reconhece, pelo cadastro de hoje, a cota de fundo que o XML mandou com ISIN de preenchimento
 * (`BR0000000000`): o CNPJ do fundo investido identifica o papel quando o cadastro tem uma cota só
 * dele. Nada é gravado; só a leitura passa a saber de quem é a linha (a mesma regra da ingestão,
 * em `shared/domain/identity`). Com várias subclasses no mesmo CNPJ, a linha segue sem instrumento.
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
  const [latest, official] = await Promise.all([
    repository.latestPositions(classIds, date, asOf.knownAt),
    repository.latestPositions(classIds, date, asOf.knownAt, OFFICIAL_SOURCES),
  ]);
  return rows.map((fund) => {
    // Subclasse encerrada sem carteira não pesa no total; a que ainda existe pesa.
    const classes = fund.classes
      .filter((c) => !c.closed || latest.has(c.id))
      .map((c) => {
        const position = latest.get(c.id) ?? null;
        return {
          ...c,
          latest: position,
          daysBehind: position ? daysBehind(position.date, date) : null,
          official: official.get(c.id) ?? null,
        };
      });
    return {
      ...fund,
      classes,
      total: fundTotal(classes.filter((c) => !c.closed).map((c) => c.latest)),
    };
  });
}

/** A carteira do dia com o custo de cada linha (compartilhada pela posição e pelo preço médio). */
async function loadDayPortfolio(params: { fundId: string; positionId: string; knownAt: Date }) {
  const header = await repository.positionHeader(params.positionId);
  if (!header || header.fundId !== params.fundId) {
    throw new AppError('Carteira não encontrada neste fundo.', 404, {
      code: 'CARTEIRA_NAO_ENCONTRADA',
    });
  }
  const previous = header.classId
    ? await repository.previousPosition(header.classId, header.date, params.knownAt)
    : null;
  const current = await repository.positionContent(header.id);
  const lines = await withQuotaInstruments(current.lines);
  const instrumentIds = [
    ...new Set(lines.flatMap((l) => (l.instrumentId ? [l.instrumentId] : []))),
  ];
  const quotaCnpjs = [
    ...new Set(lines.flatMap((l) => (l.block === 'cotas' && l.issuerCnpj ? [l.issuerCnpj] : []))),
  ];
  const [categories, classInputs, aliases, history] = await Promise.all([
    repository.instrumentCategories(instrumentIds),
    assetClassInputs(),
    repository.provisionAliases(params.fundId),
    header.classId
      ? repository.costHistory({
          classId: header.classId,
          upTo: header.date,
          knownAt: params.knownAt,
          instrumentIds,
          quotaCnpjs,
        })
      : Promise.resolve({ anchors: [], baselines: [], movements: [], events: [] }),
  ]);
  // O custo médio histórico e o resultado acumulado de cada linha (motor `positionCost`).
  const costs = costOfLines(
    lines.map((l) => ({
      order: l.order,
      block: l.block,
      instrumentId: l.instrumentId,
      issuerCnpj: l.issuerCnpj,
      quantity: l.quantity,
      marketValue: l.marketValue,
      operation: l.operation,
    })),
    history,
  );
  return {
    header,
    previous,
    plVariation: plVariationPct(header.netAssets, previous ? previous.netAssets : null),
    lines,
    assetClasses: assetClassesOfLines(lines, categories, classInputs),
    identity: plIdentity(header),
    provisions: current.provisions,
    aliases,
    costs,
    costSummary: totalCostSummary(costs.values()),
  };
}

export const fundOverviewService = {
  /**
   * Os fundos do quadro. Escopo por gestora: só entram os fundos das gestoras da pessoa (quem vê
   * todas, vê todos); o fundo de fora some da lista, sem erro.
   */
  async list(params: { date: string; asOf: AsOf; search?: string; scope: ManagerScope }) {
    const [all, allowed] = await Promise.all([
      repository.funds(params.asOf),
      fundIdsInScope(params.scope),
    ]);
    const rows = filterByFund(all, allowed, (f) => f.id).filter((f) => matches(f, params.search));
    return overview(rows, params.date, params.asOf);
  },

  /** Um fundo, com as últimas carteiras de cada subclasse (o histórico curto). */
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
   * A evolução do PL e da cota de cada subclasse até o dia (Panorama do fundo), com os pagamentos
   * ao cotista do período. A subclasse encerrada só entra se teve carteira.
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
   * A Análise de uma subclasse (pacote pagina-fundo): a Composição e os Vencimentos da última
   * carteira até o dia. O segmento e o emissor vêm do cadastro quando o ativo tem instrumento;
   * senão, do arquivo.
   */
  async analysis(params: { fundId: string; classId: string; date: string; asOf: AsOf }) {
    const [fund] = await repository.funds(params.asOf, params.fundId);
    const klass = fund?.classes.find((c) => c.id === params.classId);
    if (!fund || !klass) {
      throw new AppError('Subclasse não encontrada neste fundo nesta data.', 404, {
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
        profile: l.instrumentId ? instruments.get(l.instrumentId)?.profile : undefined,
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
        insights: computeInsights(lines, content.provisions, position.netAssets),
        maturities: computeMaturities(lines, content.provisions, position.date),
      },
    };
  },

  /**
   * A carteira do dia (aba Carteira): os totais, a identidade do PL, as linhas e as provisões (com o
   * identificação que o analista deu a cada código). A carteira tem de ser do fundo.
   */
  async dayPortfolio(params: { fundId: string; positionId: string; knownAt: Date }) {
    return loadDayPortfolio(params);
  },

  /**
   * O preço médio por ativo da carteira escolhida (Carteira › Preço Médio): para cada ativo do
   * cadastro, a quantidade, o custo médio que o motor chegou e de onde saiu, mais os lançamentos do
   * analista na subclasse (os anulados também). Só lê: o custo é do motor `positionCost`.
   */
  async costAnchors(params: { fundId: string; positionId: string; knownAt: Date }) {
    const r = await fundOverviewService.dayPortfolio(params);
    const anchors = r.header.classId ? await repository.listCostAnchors(r.header.classId) : [];
    const assets = new Map<
      string,
      {
        instrumentId: string;
        description: string;
        code: string | null;
        quantity: number;
        value: number;
        cost: LineCost;
      }
    >();
    for (const line of r.lines) {
      const cost = r.costs.get(line.order);
      if (line.instrumentId === null || !cost || cost.status === 'nao_se_aplica') continue;
      const open = assets.get(line.instrumentId);
      if (open) {
        open.quantity += line.quantity ?? 0;
        open.value += line.marketValue;
      } else {
        assets.set(line.instrumentId, {
          instrumentId: line.instrumentId,
          description: line.description,
          code: line.code,
          quantity: line.quantity ?? 0,
          value: line.marketValue,
          cost,
        });
      }
    }
    const users = await repository.userNames(
      anchors.flatMap((a) => [a.recordedBy ?? '', a.annulledBy ?? '']),
    );
    return {
      header: r.header,
      classId: r.header.classId,
      assets: [...assets.values()].sort((a, b) => b.value - a.value),
      anchors,
      users,
    };
  },

  /**
   * O analista informa o preço médio de uma posição (adendo de 15/12/2026 ao ADR 0008). Só se
   * acrescenta: o lançamento seguinte da mesma posição passa a valer, e o anterior fica no
   * histórico. A data-base não pode ser futura.
   */
  async createCostAnchor(params: {
    fundId: string;
    classId: string;
    instrumentId: string;
    description: string;
    date: string;
    quantity: number;
    averagePrice: number;
    reason: string;
    by: string | null;
    today: string;
  }) {
    if (!(await repository.fundExists(params.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    await assertClassOfFund(params.classId, params.fundId);
    if (!(await repository.instrumentExists(params.instrumentId))) {
      throw new AppError('Ativo não encontrado no cadastro.', 404, {
        code: 'ATIVO_NAO_ENCONTRADO',
      });
    }
    if (params.date > params.today) {
      throw new AppError('A data-base do preço médio não pode ser futura.', 400, {
        code: 'DATA_BASE_FUTURA',
      });
    }
    return repository.createCostAnchor({
      fundId: params.fundId,
      classId: params.classId,
      instrumentId: params.instrumentId,
      assetLabel: params.description,
      anchorDate: params.date,
      quantity: params.quantity,
      averagePrice: params.averagePrice,
      reason: params.reason,
      by: params.by,
    });
  },

  /** Anula um preço médio informado, com motivo; o lançamento fica no histórico. */
  async annulCostAnchor(params: {
    fundId: string;
    anchorId: string;
    reason: string;
    by: string | null;
  }) {
    const found = await repository.findCostAnchor(params.anchorId);
    if (!found || found.fundId !== params.fundId) {
      throw new AppError('Preço médio informado não encontrado neste fundo.', 404, {
        code: 'PRECO_MEDIO_NAO_ENCONTRADO',
      });
    }
    if (found.annulledAt) {
      throw new AppError('Este preço médio já foi anulado.', 409, {
        code: 'PRECO_MEDIO_JA_ANULADO',
      });
    }
    return repository.annulCostAnchor({
      id: found.id,
      reason: params.reason,
      by: params.by,
      now: new Date(),
    });
  },

  /**
   * As provisões da carteira contra as da anterior da mesma subclasse, por código e linha a linha,
   * com a identificação que o analista deu a cada código (pacote taxas-provisoes-extrato, regras 11 e
   * 14). Pura: só compara, nunca deduz pagamento. Sem carteira anterior, vêm só as provisões do
   * dia.
   */
  async provisions(params: { fundId: string; positionId: string; knownAt: Date }) {
    const header = await repository.positionHeader(params.positionId);
    if (!header || header.fundId !== params.fundId) {
      throw new AppError('Carteira não encontrada neste fundo.', 404, {
        code: 'CARTEIRA_NAO_ENCONTRADA',
      });
    }
    const previous = header.classId
      ? await repository.previousPosition(header.classId, header.date, params.knownAt)
      : null;
    const [current, before, aliases] = await Promise.all([
      repository.positionContent(header.id),
      previous ? repository.positionContent(previous.id) : Promise.resolve(null),
      repository.provisionAliases(params.fundId),
    ]);
    return {
      header,
      previous,
      aliases,
      comparison: compareProvisions(current.provisions, before ? before.provisions : null),
    };
  },

  /**
   * Dá, troca ou limpa a identificação de um código de provisão do fundo. Texto vazio limpa. A
   * identificação vale para o código dentro do fundo, em todas as datas (pacote, regra 14).
   */
  async setProvisionAlias(params: {
    fundId: string;
    code: string;
    alias: string | null;
    by: string | null;
  }) {
    if (!(await repository.fundExists(params.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    const alias = params.alias === null || params.alias.trim() === '' ? null : params.alias.trim();
    await repository.setProvisionAlias({
      fundId: params.fundId,
      code: params.code,
      alias,
      by: params.by,
      now: new Date(),
    });
    return { code: params.code, alias };
  },

  /**
   * A comparação da carteira com a anterior da mesma subclasse (pacote taxas-provisoes-extrato,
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
   * As taxas de administração e gestão apropriadas na competência da subclasse (a simulação: taxa
   * cadastrada × PL de base). O motor é `@shared/domain/feeEngine`; aqui só se juntam as entradas.
   */
  async classFees(params: {
    fundId: string;
    classId: string;
    month: string;
    base: DayCountBase;
    knownAt: Date;
    today: string;
  }) {
    await assertClassOfFund(params.classId, params.fundId);
    const [fees, series] = await Promise.all([
      repository.classFees(params.classId, params.fundId, feeAsOf(params.month, params)),
      repository.classNetAssetsByDay(
        params.classId,
        monthBefore(params.month),
        monthEnd(params.month),
        params.knownAt,
      ),
    ]);
    const result = monthFees(series, params.month, {
      administrationPct: fees.administrationPct,
      managementPct: fees.managementPct,
      base: params.base,
    });
    return { month: params.month, base: params.base, fees, result };
  },

  /**
   * As diferenças de quantidade entre carteiras vizinhas da subclasse num mês. Cada carteira do mês
   * é comparada com a anterior que existe; o que mudou de quantidade vira uma linha. Não são
   * operações: servem para investigar o que não tem boleta nem evento.
   */
  async classDifferences(params: {
    fundId: string;
    classId: string;
    month: string;
    knownAt: Date;
  }) {
    await assertClassOfFund(params.classId, params.fundId);
    const from = `${params.month}-01`;
    const to = monthEnd(params.month);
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
