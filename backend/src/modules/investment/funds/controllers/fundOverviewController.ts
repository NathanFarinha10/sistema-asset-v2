import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import type {
  ClassDifferencesQuery,
  AnnulCostAnchorBody,
  ClassFeesQuery,
  CostAnchorParams,
  CreateCostAnchorBody,
  FundAnalysisQuery,
  FundDetailQuery,
  FundOverviewQuery,
  FundReportQuery,
  ProvisionAliasBody,
  ProvisionAliasParams,
} from '../schemas/fundOverviewSchemas';
import { fundOverviewService } from '../services/fundOverviewService';
import { fundReportService } from '../services/fundReportService';
import { provisionAmount } from '../utils/dayPortfolio';
import { POSITION_COST_VERSION } from '../utils/positionCost';
import type { Insights } from '../utils/fundAnalysis';
import type { ClassPosition } from '../utils/fundSummary';

type Overview = Awaited<ReturnType<typeof fundOverviewService.list>>[number];

const position = (p: ClassPosition | null) =>
  p
    ? {
        carteira_id: p.positionId,
        data: p.date,
        fonte: p.source,
        reconstrucao: p.reconstruction,
        pl: p.netAssets,
        cota: p.quotaValue,
        cotas: p.quotaCount,
        concilia: p.reconciled,
      }
    : null;

/** O contrato do fundo na Operação (português, snake_case). */
const present = (fund: Overview) => ({
  id: fund.id,
  cnpj: fund.cnpj,
  nome: fund.name,
  gestora: fund.managerName,
  administrador: fund.administratorName,
  pl: fund.total.netAssets,
  data_pl: fund.total.date,
  pl_ausente: fund.total.gap,
  classes: fund.classes.map((c) => ({
    id: c.id,
    nome: c.name,
    tipo: c.kind,
    encerrada: c.closed,
    ultima_carteira: position(c.latest),
    dias_desde: c.daysBehind,
    ultima_oficial: position(c.official),
  })),
});

export const listFundOverview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundOverviewQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const funds = await fundOverviewService.list({
      date,
      asOf,
      search: query.busca,
      scope: await getManagerScope(req),
    });
    res.json({ data: date, fundos: funds.map(present) });
  } catch (error) {
    next(error);
  }
};

/** A evolução do PL e da cota patrimonial de cada subclasse, com os pagamentos ao cotista. */
export const getFundEvolution: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundOverviewQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { fund, classes } = await fundOverviewService.evolution({
      fundId: req.params.id,
      date,
      asOf,
    });
    res.json({
      data: date,
      fundo_id: fund.id,
      classes: classes.map((c) => ({
        id: c.id,
        nome: c.name,
        encerrada: c.closed,
        pontos: c.points.map((p) => ({
          data: p.date,
          pl: p.netAssets,
          cota: p.quotaValue,
          fonte: p.source,
        })),
        retorno_acumulado: c.accumulatedReturn,
        pagamentos: {
          quantidade: c.payouts.count,
          total: c.payouts.total,
          sem_valor: c.payouts.unpriced,
        },
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getFundOverview: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundDetailQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { fund, history, lines, carrierId, structure } = await fundOverviewService.detail({
      fundId: req.params.id,
      date,
      asOf,
      history: query.historico,
    });
    const base = present(fund);
    res.json({
      data: date,
      fundo: {
        ...base,
        classe_da_carteira: carrierId,
        classes: base.classes.map((c) => ({
          ...c,
          linhas_da_ultima: c.ultima_carteira ? (lines.get(c.ultima_carteira.carteira_id) ?? 0) : 0,
          historico: (history.get(c.id) ?? []).map(position),
        })),
        estrutura: structure
          ? {
              classes: structure.rows.map((r) => ({
                id: r.id,
                nome: r.name,
                tipo: r.kind,
                senioridade: r.seniority,
                pl: r.netAssets,
                participacao: r.share,
                cota: r.quotaValue,
                data: r.date,
              })),
              pl_total: structure.total,
              subordinacao: structure.subordination,
              subordinacao_subordinada: structure.subordinatedOnly,
              mesma_data: structure.sameDate,
            }
          : null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** Análise da subclasse: Composição e Vencimentos da última carteira até a data. */
/** O relatório gerencial da subclasse, em PDF (arquivo para baixar). */
export const getFundReport: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundReportQuery;
    const now = new Date();
    const today = dayInSaoPaulo(now);
    const date = query.data ?? today;
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { pdf, fileName } = await fundReportService.generate({
      fundId: req.params.id,
      classId: query.classe,
      date,
      asOf,
      today,
      generatedAt: now,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}.pdf"`);
    res.setHeader('Content-Length', String(pdf.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(pdf);
  } catch (error) {
    next(error);
  }
};

export const getFundAnalysis: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const query = req.query as unknown as FundAnalysisQuery;
    const now = new Date();
    const date = query.data ?? dayInSaoPaulo(now);
    const asOf = asOfFromDates(date, query.conhecido, now);
    const r = await fundOverviewService.analysis({
      fundId: req.params.id,
      classId: query.classe,
      date,
      asOf,
    });
    const a = r.analysis;
    res.json({
      data: date,
      classe: { id: r.klass.id, nome: r.klass.name },
      carteira: position(r.position),
      analise: a
        ? {
            versao: a.version,
            linhas: a.lineCount,
            composicao: {
              perfil: a.composition.profile,
              credito: {
                exposicao: a.composition.credit.exposure,
                pct_pl: a.composition.credit.pctPl,
                pdd_estimada: a.composition.credit.pddEstimated,
                pdd_pct_credito: a.composition.credit.pddPctCredit,
                provisionado: a.composition.credit.provisionedValue,
                provisionado_pct_credito: a.composition.credit.provisionedPctCredit,
                maiores_pdd: a.composition.credit.topProvisioned.map((p) => ({
                  descricao: p.description,
                  emissor: p.issuer,
                  valor: p.marketValue,
                  pct_provisao: p.provisionPct,
                  provisao: p.provisionValue,
                  indexador: p.indexer,
                  vencimento: p.maturity,
                })),
              },
              emissores: {
                quantidade: a.composition.issuers.count,
                maior_pct_pl: a.composition.issuers.largestPctPl,
                cinco_maiores_pct_pl: a.composition.issuers.top5PctPl,
                maiores: a.composition.issuers.top.map((i) => ({
                  cnpj: i.cnpj,
                  nome: i.label,
                  valor: i.value,
                  pct_pl: i.pctPl,
                })),
              },
              por_segmento: a.composition.bySegment.map(bucketOut),
              por_indexador: a.composition.byIndexer.map(bucketOut),
              derivativos: {
                tem: a.composition.derivatives.hasAny,
                exposicao_bruta: a.composition.derivatives.grossExposure,
                exposicao_bruta_pct_pl: a.composition.derivatives.grossPctPl,
                exposicao_liquida: a.composition.derivatives.netExposure,
                vendido: a.composition.derivatives.shortValue,
                vendido_pct_pl: a.composition.derivatives.shortPctPl,
                vendidas: a.composition.derivatives.shortCount,
                opcoes: a.composition.derivatives.options.map((o) => ({
                  descricao: o.description,
                  codigo: o.code,
                  ativo_base: o.underlying,
                  operacao: o.operation,
                  strike: o.strike,
                  vencimento: o.maturity,
                  valor: o.marketValue,
                  hedge: o.hedge,
                })),
                aluguel: a.composition.derivatives.lending.map((l) => ({
                  descricao: l.description,
                  codigo: l.code,
                  nocional: l.notional,
                  taxa: l.rate,
                  vencimento: l.maturity,
                })),
                aluguel_total: a.composition.derivatives.lendingNotional,
                aluguel_pct_pl: a.composition.derivatives.lendingPctPl,
              },
              lacunas: {
                credito_sem_pdd_no_arquivo: a.composition.gaps.creditWithoutProvisionData,
                credito_sem_emissor: a.composition.gaps.creditWithoutIssuer,
              },
            },
            indicadores: insightsOut(a.insights),
            vencimentos: {
              faixas: a.maturities.buckets.map((b) => ({
                chave: b.key,
                rotulo: b.label,
                valor: b.value,
                quantidade: b.count,
                pct: b.pct,
              })),
              sem_vencimento: a.maturities.noMaturityValue,
              vencido: a.maturities.overdueValue,
              prazo_medio_dias: a.maturities.weightedAvgTermDays,
              taxas: {
                manchete: a.maturities.rates.headline,
                base: a.maturities.rates.rateValue,
                familias: a.maturities.rates.families.map((f) => ({
                  familia: f.family,
                  rotulo: f.label,
                  taxa_media: f.avgRate,
                  valor: f.value,
                  pct: f.pctOfRated,
                  quantidade: f.count,
                })),
                fora_da_media: a.maturities.rates.excluded.map((e) => ({
                  descricao: e.description,
                  taxa: e.rate,
                  valor: e.value,
                })),
              },
              proximos: a.maturities.upcoming.map((m) => ({
                descricao: m.description,
                emissor: m.issuer,
                vencimento: m.maturity,
                valor: m.marketValue,
                indexador: m.indexer,
                dias: m.days,
                risco: m.riskLevel,
              })),
              fluxo: a.maturities.cashflow.map((e) => ({
                data: e.date,
                sentido: e.direction,
                codigo: e.code,
                valor: e.value,
              })),
              a_receber: a.maturities.receivable,
              a_pagar: a.maturities.payable,
            },
          }
        : null,
    });
  } catch (error) {
    next(error);
  }
};

/** Os indicadores que seguem a carteira (Análise › Composição), no contrato externo. */
const insightsOut = (i: Insights) => ({
  perfil_da_carteira: { chave: i.character.key, pct_pl: i.character.pctPl },
  concentracao: {
    top1_pct_pl: i.concentration.top1PctPl,
    top5_pct_pl: i.concentration.top5PctPl,
    top10_pct_pl: i.concentration.top10PctPl,
    hhi: i.concentration.hhi,
    numero_efetivo: i.concentration.effectiveCount,
    maiores: i.concentration.positions.map((p) => ({
      descricao: p.description,
      codigo: p.code,
      tipo: p.type,
      valor: p.value,
      pct_pl: p.pctPl,
    })),
  },
  liquidez: {
    caixa: i.liquidity.cash,
    titulos_publicos: i.liquidity.publicSecurities,
    listados: i.liquidity.listed,
    imediata: i.liquidity.immediate,
    imediata_pct_pl: i.liquidity.immediatePctPl,
    a_pagar: i.liquidity.payable,
    a_receber: i.liquidity.receivable,
    cobertura: i.liquidity.coverage,
  },
  por_tipo: i.byType.map(bucketOut),
  fundos: i.funds && {
    quantidade: i.funds.count,
    valor: i.funds.value,
    pct_pl: i.funds.pctPl,
    listados_valor: i.funds.listedValue,
    listados_pct_fundos: i.funds.listedPctFunds,
    nao_listados_valor: i.funds.unlistedValue,
    posicoes: i.funds.holdings.map((h) => ({
      descricao: h.description,
      codigo: h.code,
      tipo: h.type,
      emissor: h.issuer,
      valor: h.value,
      pct_pl: h.pctPl,
      listado: h.listed,
      gestor: h.manager,
      segmento: h.segment,
    })),
    por_gestor: i.funds.byManager.map(bucketOut),
    por_segmento: i.funds.bySegment.map(bucketOut),
    sem_gestor: i.funds.withoutManager,
  },
  credito: i.credit && {
    devedores: {
      quantidade: i.credit.debtors.count,
      maior_pct_pl: i.credit.debtors.largestPctPl,
      cinco_maiores_pct_pl: i.credit.debtors.top5PctPl,
      maiores: i.credit.debtors.top.map((d) => ({
        chave: d.key,
        nome: d.name,
        cnpj: d.cnpj,
        valor: d.value,
        pct_pl: d.pctPl,
        ativos: d.assets,
      })),
      sem_devedor: {
        quantidade: i.credit.debtors.withoutDebtor.count,
        valor: i.credit.debtors.withoutDebtor.value,
      },
    },
    por_rating: i.credit.byRating.map(bucketOut),
  },
  imoveis: i.realEstate && {
    unidades: i.realEstate.units,
    valor: i.realEstate.value,
    pct_pl: i.realEstate.pctPl,
    area_total: i.realEstate.totalArea,
    por_empreendimento: i.realEstate.byDevelopment.map((d) => ({
      chave: d.key,
      rotulo: d.label,
      valor: d.value,
      pct_pl: d.pctPl,
      unidades: d.units,
      area: d.area,
      cidades: d.cities,
    })),
    por_tipo: i.realEstate.byUnitType.map(bucketOut),
  },
});

const bucketOut = (b: {
  key: string;
  label: string;
  value: number;
  pctPl: number;
  count: number;
}) => ({
  chave: b.key,
  rotulo: b.label,
  valor: b.value,
  pct_pl: b.pctPl,
  quantidade: b.count,
});

/** A carteira do dia: totais, identidade do PL, linhas e provisões (com a identificação do código). */
export const getDayPortfolio: RequestHandler<{ id: string; carteiraId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const query = req.query as unknown as FundOverviewQuery;
    const asOf = asOfFromDates(query.data, query.conhecido, new Date());
    const r = await fundOverviewService.dayPortfolio({
      fundId: req.params.id,
      positionId: req.params.carteiraId,
      knownAt: asOf.knownAt,
    });
    /** A classe de ativo da linha no contrato externo; nula na linha sem instrumento. */
    const assetClassOf = (instrumentId: string | null) => {
      const found = instrumentId ? r.assetClasses.get(instrumentId) : undefined;
      return found ? { id: found.id, nome: found.name } : null;
    };
    res.json({
      carteira: {
        id: r.header.id,
        data: r.header.date,
        fonte: r.header.source,
        pl: r.header.netAssets,
        cota: r.header.quotaValue,
        cotas: r.header.quotaCount,
        total_ativos: r.header.totalAssets,
        a_receber: r.header.receivables,
        a_pagar: r.header.payables,
        concilia: r.header.reconciled,
      },
      identidade: {
        ativos: r.identity.totalAssets,
        a_receber: r.identity.receivables,
        a_pagar: r.identity.payables,
        pl: r.identity.netAssets,
        diferenca: r.identity.difference,
        fecha: r.identity.closes,
      },
      anterior: r.previous ? { id: r.previous.id, data: r.previous.date } : null,
      variacao_pl_pct: r.plVariation,
      resultado_acumulado: {
        versao: POSITION_COST_VERSION,
        total: r.costSummary.total,
        ativos_com_custo: r.costSummary.withCost,
        ativos_aplicaveis: r.costSummary.applicable,
        completo: r.costSummary.complete,
      },
      linhas: r.lines.map((l) => {
        const cost = r.costs.get(l.order);
        return {
          ordem: l.order,
          bloco: l.block,
          classe_ativo: assetClassOf(l.instrumentId),
          descricao: l.description,
          codigo: l.code,
          isin: l.isin,
          emissor_cnpj: l.issuerCnpj,
          indexador: l.indexer,
          taxa: rateOf(l.fields),
          vencimento: l.maturity,
          quantidade: l.quantity,
          pu: l.unitPrice,
          valor: l.marketValue,
          pct_pl: r.header.netAssets ? (l.marketValue / r.header.netAssets) * 100 : null,
          pdd_pct: l.provisionPct,
          pdd_valor: provisionAmount(l.marketValue, l.provisionPct),
          custo_medio: cost?.averageCost ?? null,
          custo_total: cost?.totalCost ?? null,
          rentabilidade_acumulada_pct: cost?.accumulatedReturnPct ?? null,
          resultado_acumulado: cost?.accumulatedResult ?? null,
          custo_situacao: cost?.status ?? 'nao_se_aplica',
          custo_base: cost?.basis ?? null,
          custo_desde: cost?.since ?? null,
          operacao: l.operation,
          instrumento_id: l.instrumentId,
        };
      }),
      provisoes: r.provisions.map((p) => ({
        codigo: p.code,
        apelido: p.code === null ? null : (r.aliases.get(p.code) ?? null),
        sentido: p.direction,
        data: p.date,
        valor: p.value,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** O cupom da linha, como o arquivo traz (`coupom`); sem ele, nulo. */
const rateOf = (fields: Record<string, unknown>): number | null => {
  const v = fields.coupom;
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Comparação da carteira com a anterior da mesma subclasse (linha a linha, sem deduzir operação). */
export const getComparison: RequestHandler<{ id: string; carteiraId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const r = await fundOverviewService.comparison({
      fundId: req.params.id,
      positionId: req.params.carteiraId,
      knownAt: new Date(),
    });
    res.json({
      carteira: { id: r.header.id, data: r.header.date, fonte: r.header.source },
      anterior: r.previous ? { id: r.previous.id, data: r.previous.date } : null,
      comparacao: r.comparison
        ? {
            versao: r.comparison.methodVersion,
            totais: {
              hoje: r.comparison.currentTotal,
              anterior: r.comparison.previousTotal,
              variacao: r.comparison.totalDelta,
            },
            quantidades: {
              entrou: r.comparison.counts.entrou,
              saiu: r.comparison.counts.saiu,
              alterado: r.comparison.counts.alterado,
              igual: r.comparison.counts.igual,
            },
            linhas: r.comparison.rows.map((row) => ({
              chave: row.key,
              descricao: row.description,
              instrumento_id: row.instrumentId,
              categoria: row.category,
              mudancas: row.changes,
              hoje: row.current
                ? {
                    lotes: row.current.lots,
                    quantidade: row.current.quantity,
                    pu: row.current.unitPrice,
                    valor: row.current.value,
                  }
                : null,
              anterior: row.previous
                ? {
                    lotes: row.previous.lots,
                    quantidade: row.previous.quantity,
                    pu: row.previous.unitPrice,
                    valor: row.previous.value,
                  }
                : null,
              variacao_valor: row.valueDelta,
              variacao_valor_pct: row.valueDeltaPct,
              variacao_pu: row.unitPriceDelta,
              variacao_pu_pct: row.unitPriceDeltaPct,
              variacao_quantidade: row.quantityDelta,
              valor_da_variacao_quantidade: row.quantityDeltaValue,
            })),
          }
        : null,
    });
  } catch (error) {
    next(error);
  }
};

/** A simulação das taxas apropriadas na competência da subclasse (taxa cadastrada × PL de base). */
export const getClassFees: RequestHandler<{ id: string; classId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const query = req.query as unknown as ClassFeesQuery;
    const today = dayInSaoPaulo(new Date());
    const r = await fundOverviewService.classFees({
      fundId: req.params.id,
      classId: req.params.classId,
      month: query.mes ?? today.slice(0, 7),
      base: query.base as 252 | 360 | 365,
      knownAt: new Date(),
      today,
    });
    res.json({
      competencia: r.month,
      base: r.base,
      taxas_cadastradas: {
        administracao: r.fees.administrationPct,
        gestao: r.fees.managementPct,
        custodia: r.fees.custodyPct,
      },
      apropriacao: {
        versao: r.result.methodVersion,
        administracao: r.result.administrationTotal,
        gestao: r.result.managementTotal,
        total: r.result.total,
        pl_medio: r.result.averageNetAssets,
        dias_apropriados: r.result.accrualDays,
        custo_efetivo_aa: r.result.effectiveAnnualPct,
        dias_sem_base: r.result.daysWithoutBase,
        dias: r.result.days.map((d) => ({
          data: d.date,
          pl_base: d.baseNetAssets,
          data_pl_base: d.baseDate,
          dias: d.accrualDays,
          administracao: d.administration,
          gestao: d.management,
          total: d.total,
          administracao_acumulada: d.administrationAccrued,
          gestao_acumulada: d.managementAccrued,
          total_acumulado: d.totalAccrued,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Diferenças de quantidade entre carteiras vizinhas da subclasse num mês. Não são operações: a
 * operação nasce de boleta ou de evento; isto é o que se investiga quando falta uma e o outro.
 */
export const getClassDifferences: RequestHandler<{ id: string; classId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const query = req.query as unknown as ClassDifferencesQuery;
    const today = dayInSaoPaulo(new Date());
    const r = await fundOverviewService.classDifferences({
      fundId: req.params.id,
      classId: req.params.classId,
      month: query.mes ?? today.slice(0, 7),
      knownAt: new Date(),
    });
    res.json({
      competencia: r.month,
      versao: r.version,
      dias: r.groups.map((g) => ({
        data: g.date,
        carteira_anterior: g.previousDate,
        soma_aproximada: g.approxNet,
        itens: g.items.map((i) => ({
          chave: i.key,
          descricao: i.description,
          instrumento_id: i.instrumentId,
          sentido: i.direction,
          presenca: i.presence,
          variacao_quantidade: i.quantityDelta,
          pu: i.unitPrice,
          valor_aproximado: i.approxValue,
        })),
      })),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * As provisões da carteira contra as da anterior da mesma subclasse: por código e linha a linha, com
 * a identificação de cada código. O que sumiu não é dito pagamento: é só a diferença entre duas carteiras.
 */
export const getProvisions: RequestHandler<{ id: string; carteiraId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const r = await fundOverviewService.provisions({
      fundId: req.params.id,
      positionId: req.params.carteiraId,
      knownAt: new Date(),
    });
    const aliasOf = (code: string | null) => (code === null ? null : (r.aliases.get(code) ?? null));
    const c = r.comparison;
    const totals = (t: { today: number; previous: number | null; delta: number | null }) => ({
      hoje: t.today,
      anterior: t.previous,
      variacao: t.delta,
    });
    res.json({
      carteira: { id: r.header.id, data: r.header.date, fonte: r.header.source },
      anterior: r.previous ? { id: r.previous.id, data: r.previous.date } : null,
      versao: c.version,
      totais: { a_pagar: totals(c.totals.payable), a_receber: totals(c.totals.receivable) },
      quantidades: c.counts,
      por_codigo: c.groups.map((g) => ({
        chave: g.key,
        codigo: g.code,
        apelido: aliasOf(g.code),
        sentido: g.direction,
        quantidade: g.count,
        quantidade_anterior: g.previousCount,
        total: g.total,
        total_anterior: g.previousTotal,
        variacao: g.delta,
        variacao_pct: g.deltaPct,
        situacao: g.status,
      })),
      linhas: c.rows.map((row) => ({
        chave: row.key,
        codigo: row.code,
        apelido: aliasOf(row.code),
        sentido: row.direction,
        data: row.date,
        valor: row.value,
        valor_anterior: row.previousValue,
        variacao: row.delta,
        variacao_pct: row.deltaPct,
        situacao: row.status,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/** Dá, troca ou limpa a identificação de um código de provisão do fundo (`editar_cadastro`). */
export const putProvisionAlias: RequestHandler<ProvisionAliasParams> = async (req, res, next) => {
  try {
    const body = req.body as ProvisionAliasBody;
    const saved = await fundOverviewService.setProvisionAlias({
      fundId: req.params.id,
      code: req.params.codigo,
      alias: body.apelido,
      by: req.auth?.userId ?? null,
    });
    res.json({ codigo: saved.code, apelido: saved.alias });
  } catch (error) {
    next(error);
  }
};

type CostAnchorRecord = Awaited<ReturnType<typeof fundOverviewService.createCostAnchor>>;

const anchorOut = (a: CostAnchorRecord, users: Map<string, string>) => ({
  id: a.id,
  classe_id: a.classId,
  instrumento_id: a.instrumentId,
  descricao: a.assetLabel,
  data_base: a.anchorDate,
  quantidade: a.quantity,
  preco_medio: a.averagePrice,
  motivo: a.reason,
  registrado_em: a.recordedAt.toISOString(),
  registrado_por: a.recordedBy ? (users.get(a.recordedBy) ?? null) : null,
  situacao: a.annulledAt ? 'anulado' : 'vigente',
  anulado_em: a.annulledAt ? a.annulledAt.toISOString() : null,
  anulado_por: a.annulledBy ? (users.get(a.annulledBy) ?? null) : null,
  motivo_anulacao: a.annulReason,
});

/** O preço médio por ativo da carteira e os lançamentos do analista na subclasse. */
export const getCostAnchors: RequestHandler<{ id: string; carteiraId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const query = req.query as unknown as FundOverviewQuery;
    const asOf = asOfFromDates(query.data, query.conhecido, new Date());
    const r = await fundOverviewService.costAnchors({
      fundId: req.params.id,
      positionId: req.params.carteiraId,
      knownAt: asOf.knownAt,
    });
    res.json({
      carteira: { id: r.header.id, data: r.header.date, classe_id: r.classId },
      versao: POSITION_COST_VERSION,
      ativos: r.assets.map((a) => ({
        instrumento_id: a.instrumentId,
        descricao: a.description,
        codigo: a.code,
        quantidade: a.quantity,
        valor: a.value,
        custo_medio: a.cost.averageCost,
        custo_situacao: a.cost.status,
        custo_base: a.cost.basis,
        custo_desde: a.cost.since,
      })),
      lancamentos: r.anchors.map((a) => anchorOut(a, r.users)),
    });
  } catch (error) {
    next(error);
  }
};

/** O analista informa o preço médio de uma posição (`informar_preco_medio`). */
export const postCostAnchor: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as CreateCostAnchorBody;
    const now = new Date();
    const saved = await fundOverviewService.createCostAnchor({
      fundId: req.params.id,
      classId: body.classe_id,
      instrumentId: body.instrumento_id,
      description: body.descricao,
      date: body.data_base,
      quantity: body.quantidade,
      averagePrice: body.preco_medio,
      reason: body.motivo,
      by: req.auth?.userId ?? null,
      today: dayInSaoPaulo(now),
    });
    res.status(201).json(anchorOut(saved, new Map()));
  } catch (error) {
    next(error);
  }
};

/** Anula o preço médio informado, com motivo (`informar_preco_medio`). */
export const postAnnulCostAnchor: RequestHandler<CostAnchorParams> = async (req, res, next) => {
  try {
    const saved = await fundOverviewService.annulCostAnchor({
      fundId: req.params.id,
      anchorId: req.params.anchorId,
      reason: (req.body as AnnulCostAnchorBody).motivo,
      by: req.auth?.userId ?? null,
    });
    res.json(anchorOut(saved, new Map()));
  } catch (error) {
    next(error);
  }
};
