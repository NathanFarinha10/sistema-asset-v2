import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';
import type { ConstructionCurve, ProjectTimeline } from '../utils/constructionCurve';
import type { EquityDashboard } from '../utils/dashboard';
import type { OrganogramNode } from '../utils/organogram';
import type { ProjectionSummary } from '../utils/projection';
import type { CapitalControlResult } from '../utils/capitalControl';
import type { BookResult } from '../utils/book';
import { FLOW_RUBRIC_IDS, rubricIdOf, rubricKeyOf } from '../utils/flowAdjustments';
import { LEGACY_FLOW_COLUMNS } from '../utils/legacyImport';
import type {
  AdjustFlowBody,
  ReleaseFlowParams,
  BookParams,
  ContextQuery,
  CreateBookBody,
  ProjectParams,
  ProjectQuery,
  UpdateBookBody,
} from '../schemas/equitySchemas';
import { equityAdjustmentService } from '../services/equityAdjustmentService';
import { equityBookService } from '../services/equityBookService';
import { equityReadService } from '../services/equityReadService';

/**
 * Gestão › Monitoramento › Real Estate Equity: leitura do dashboard, dos empreendimentos, do
 * organograma e dos books; e a escrita dos books. O contrato externo é em português `snake_case`; a
 * conversão dos motores (em inglês) é feita aqui.
 */

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const today = () => new Date().toISOString().slice(0, 10);
const day = (date: Date | null): string | null => (date ? date.toISOString().slice(0, 10) : null);
const knownAt = (query: ContextQuery) =>
  query.conhecido ? new Date(`${query.conhecido}T23:59:59.999Z`) : new Date();

/* ------------------------------------------ conversores ------------------------------------------ */

const summaryOf = (s: ProjectionSummary) => ({
  meses: s.months,
  inicio: s.start,
  fim: s.end,
  resultado_antes: s.totalBefore,
  resultado_apos: s.totalAfter,
  custo_do_financiamento: s.financingCost,
  capital_exigido_antes: s.peakExposureBefore,
  capital_exigido_apos: s.peakExposureAfter,
  mes_do_pico_antes: s.peakExposureMonthBefore,
  mes_do_pico_apos: s.peakExposureMonthAfter,
  payback_antes: s.breakevenMonthBefore,
  payback_apos: s.breakevenMonthAfter,
  tir_antes: s.irrBefore,
  tir_apos: s.irrAfter,
  capital_poupado: s.capitalSavedByFinancing,
});

const curveOf = (c: ConstructionCurve) => ({
  base: c.basis,
  total: c.total,
  pos_obra_total: c.postConstructionTotal,
  taxa_de_obra_total: c.constructionFeeTotal,
  inicio: c.start,
  fim: c.end,
  duracao_meses: c.durationMonths,
  pico: c.peak ? { mes: c.peak.month, valor: c.peak.value } : null,
  hoje: c.today ? { mes: c.today.month, pct: c.today.pct, fase: c.today.phase } : null,
  pos_obra_ate: c.postConstructionEnd,
  marcos: c.milestones.map((m) => ({ mes: m.month, rotulo: m.label, tipo: m.kind })),
  pontos: c.points.map((p) => ({
    mes: p.month,
    obra_do_mes: p.monthly,
    obra_acumulada: p.cumulative,
    pct: p.pct,
  })),
});

const timelineOf = (t: ProjectTimeline) => ({
  empreendimento_id: t.projectId,
  nome: t.name,
  fatia: t.stakePct,
  fase: t.status,
  inicio: t.start,
  fim: t.end,
  obra_inicio: t.constructionStart,
  obra_fim: t.constructionEnd,
  obra_total: t.constructionTotal,
  obra_pct_hoje: t.constructionPctToday,
  lancamento: t.launch,
  entrega: t.delivery,
  fim_de_obra: t.constructionEndMilestone,
  financiamento_inicio: t.financingStart,
  financiamento_fim: t.financingEnd,
  financiamento_meses: t.financingMonths,
  financiado: t.financingDrawn,
  amortizado: t.financingRepaid,
  desligamento: t.payoffMonth,
  liberacao_fim: t.drawdownEnd,
  amortizacao_inicio: t.repaymentStart,
  obra_prevista: t.plannedCurve.map((p) => ({ mes: p.month, pct: p.pct })),
  obra_medida: t.measuredCurve.map((p) => ({ mes: p.month, pct: p.pct })),
  obra_pct_medida: t.constructionPctMeasured,
  desvio_da_obra: t.constructionDeviation,
});

const controlOf = (c: CapitalControlResult | null) =>
  c === null
    ? null
    : {
        aplicavel: c.applicable,
        chamado: c.totalCalled,
        devolvido: c.totalReturned,
        liquido: c.netInvested,
        pico: c.peakExposure,
        mes_do_pico: c.peakExposureMonth,
        primeira_chamada: c.firstCallMonth,
        primeira_devolucao: c.firstReturnMonth,
        payback: c.paybackMonth,
        tir: c.irr,
        linhas: c.rows.map((r) => ({
          mes: r.month,
          fluxo: r.netCashFlow,
          chamada: r.capitalCall,
          devolucao: r.distribution,
          caixa_depois: r.afterInvestment,
          cash_on_cash_acumulado: r.cashOnCashCumulative,
        })),
      };

function dashboardOf(d: EquityDashboard) {
  return {
    data: d.asOf,
    projetos: d.count,
    entregues: d.delivered,
    vgv_total: d.totalVgv,
    unidades_total: d.totalUnits,
    projetos_com_unidades: d.projectsWithUnits,
    metricas: {
      aportado: d.portfolio.paidIn,
      distribuido: d.portfolio.distributions,
      nav: d.portfolio.nav,
      dpi: d.portfolio.dpi,
      rvpi: d.portfolio.rvpi,
      moic: d.portfolio.moic,
      tir_agregada: d.portfolio.pooledIrr,
    },
    curva_j: d.jCurve.map((p) => ({
      data: p.date,
      aportado_acumulado: p.cumulativeContribution,
      distribuido_acumulado: p.cumulativeDistribution,
      liquido_acumulado: p.cumulativeNet,
    })),
    safras: d.byVintage.map((v) => ({
      safra: v.vintage,
      projetos: v.count,
      aportado: v.paidIn,
      distribuido: v.distributions,
      nav: v.nav,
      tvpi: v.tvpi,
      dpi: v.dpi,
      tir: v.irr,
    })),
    consolidado: summaryOf(d.consolidated),
    curva_de_exposicao: d.exposureCurve.map((p) => ({ mes: p.month, acumulado: p.cumulative })),
    track_record: d.trackRecord.map((t) => ({
      id: t.id,
      nome: t.name,
      fase: t.phase,
      entregue: t.delivered,
      vgv: t.vgv,
      unidades: t.units,
      ticket_medio: t.averageTicket,
      capital_exigido: t.peakExposure,
      resultado: t.projectedProfit,
      tir: t.irr,
      payback: t.breakevenMonth,
      payback_meses: t.breakevenMonths,
      fonte: t.source,
    })),
    sem_fluxo: d.projectsWithoutFlow,
    // De onde vêm os números: o capital é modelado pela planilha, e o NAV é a 100% do projeto.
    origem: { capital: 'modelado_planilha', nav: 'projeto_100' },
  };
}

function bookResultOf(r: BookResult) {
  return {
    vgv_alocado: r.totalAllocatedVgv,
    unidades_alocadas: r.totalAllocatedUnits,
    resumo: summaryOf(r.summary),
    fluxo_mensal: r.monthlyFlow.map((p) => ({
      mes: p.month,
      antes: p.beforeFinancing,
      apos: p.afterFinancing,
      acumulado_antes: p.cumulativeBefore,
      acumulado_apos: p.cumulativeAfter,
    })),
    itens: r.items.map((i) => ({
      empreendimento_id: i.projectId,
      nome: i.name,
      fase: i.phase,
      cidade: i.city,
      uf: i.state,
      fatia: i.stakePct,
      vgv_alocado: i.allocatedVgv,
      unidades_alocadas: i.allocatedUnits,
      ticket_medio: i.averageTicket,
      inicio: i.start,
      fim: i.end,
      fluxo_mensal: i.monthlyFlow.map((p) => ({
        mes: p.month,
        antes: p.beforeFinancing,
        apos: p.afterFinancing,
      })),
      cenarios: i.scenarios
        ? {
            antes: {
              capital_exigido: i.scenarios.before.peakExposure,
              resultado: i.scenarios.before.profit,
              tir: i.scenarios.before.irr,
              payback: i.scenarios.before.breakevenMonth,
            },
            apos: {
              capital_exigido: i.scenarios.after.peakExposure,
              resultado: i.scenarios.after.profit,
              tir: i.scenarios.after.irr,
              payback: i.scenarios.after.breakevenMonth,
            },
          }
        : null,
    })),
    obra: {
      total: r.construction.total,
      inicio: r.construction.start,
      fim: r.construction.end,
      pico: r.construction.peak
        ? { mes: r.construction.peak.month, valor: r.construction.peak.value }
        : null,
      executado_pct: r.construction.todayPct,
      projetos_pelo_custo_cheio: r.construction.fullCostProjects,
      pontos: r.construction.points.map((p) => ({
        mes: p.month,
        obra_do_mes: p.monthly,
        obra_acumulada: p.cumulative,
        pct: p.pct,
      })),
    },
    linha_do_tempo: r.timeline.map(timelineOf),
    sem_fluxo: r.withoutFlow,
  };
}

const organogramNodeOf = (n: OrganogramNode): Record<string, unknown> => ({
  instrumento_id: n.instrumentId,
  nome: n.name,
  percentual: n.pct,
  percentual_efetivo: n.effectivePct,
  empreendimento_id: n.projectId,
  outros_socios: n.partners.map((p) => ({
    instrumento_id: p.instrumentId,
    nome: p.name,
    percentual: p.pct,
  })),
  falta_para_100: n.remainderPct,
  detem: n.children.map(organogramNodeOf),
});

/* -------------------------------------------- leitura -------------------------------------------- */

export const getDashboard: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ContextQuery;
    const view = await equityReadService.dashboard(
      query.data ?? today(),
      knownAt(query),
      await getManagerScope(req),
    );
    res.json({
      ...dashboardOf(view.dashboard),
      participacao_na_carteira: view.participation.map((p) => ({
        instrumento_id: p.instrumentId,
        nome: p.name,
        valor: p.value,
        de: p.fromDate,
        ate: p.toDate,
        fundos: p.holders.map((h) => ({
          fundo_id: h.fundId,
          fundo: h.fundName,
          data: h.date,
          valor: h.value,
        })),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getProject: RequestHandler<ProjectParams> = async (req, res, next) => {
  try {
    const query = req.query as unknown as ProjectQuery;
    const asOf = query.data ?? today();
    const d = await equityReadService.project(req.params.id, asOf, query.taxa, knownAt(query));
    res.json({
      empreendimento: {
        id: d.id,
        nome: d.name,
        dados: d.facts
          ? {
              fase: d.facts.phase,
              vgv: d.facts.vgv,
              custo_total: d.facts.totalCost,
              unidades: d.facts.units,
              ticket_medio: d.facts.vgv && d.facts.units ? d.facts.vgv / d.facts.units : null,
              inicio: d.facts.startDate,
              cidade: d.facts.city,
              uf: d.facts.state,
              vigente_desde: d.facts.validFrom,
            }
          : null,
        data: asOf,
      },
      metricas: {
        aportado: d.metrics.totalContributed,
        distribuido: d.metrics.totalDistributed,
        aportado_liquido: d.metrics.netInvested,
        resultado_projetado: d.metrics.projectedProfit,
        tir_projetada: d.metrics.projectedIrr,
        tir_realizada: d.metrics.realizedIrr,
        capital_exigido: d.metrics.peakExposure,
        capital_ainda_exigido: d.metrics.outstandingCapital,
        payback: d.metrics.breakevenMonth,
        payback_meses: d.metrics.breakevenMonths,
        nav: d.metrics.navEstimate,
        fonte: d.metrics.source,
      },
      projecao: d.projection
        ? {
            resumo: summaryOf(d.projection.summary),
            pontos: d.projection.points.map((p) => ({
              mes: p.month,
              antes: p.beforeFinancing,
              apos: p.afterFinancing,
              acumulado_antes: p.cumulativeBefore,
              acumulado_apos: p.cumulativeAfter,
            })),
          }
        : null,
      obra: curveOf(d.curve),
      linha_do_tempo: timelineOf(d.timeline),
      grade: d.flowSeries.map((r) => ({
        mes: r.month,
        vendas_liquidas: r.netUnitsSold,
        vgv_liquido: r.netSales,
        receita: r.revenue,
        gastos: r.totalCosts,
        antes_do_financiamento: r.beforeFinancing,
        acumulado_antes: r.cumulativeBefore,
        saldo_mensal: r.monthlyBalance,
        acumulado_apos: r.cumulativeAfter,
        evolucao_da_obra: r.constructionProgress,
      })),
      capital: {
        // Capital MODELADO pela planilha (necessidade de investimento e retorno), não caixa.
        origem: 'modelado_planilha',
        movimentos: d.exposure.map((p) => ({
          data: p.date,
          aporte: p.contribution,
          distribuicao: p.distribution,
          acumulado: p.cumulative,
        })),
        controle: controlOf(d.capitalControl),
      },
      marcacoes: d.valuations.map((v) => ({
        data: v.date,
        metodo: v.method,
        valor: v.value,
        base: v.basis,
        nota: v.note,
      })),
      ponte_do_nav: {
        aportado_liquido: d.navBridge.netInvested,
        valorizacao: d.navBridge.appreciation,
        nav: d.navBridge.nav,
        avaliado: d.navBridge.isAppraised,
        ultima_marcacao: d.navBridge.lastValuationDate,
        periodos: d.navBridge.periods.map((p) => ({
          data: p.date,
          metodo: p.method,
          nav: p.nav,
          aportes: p.contributions,
          distribuicoes: p.distributions,
          valorizacao: p.appreciation,
        })),
      },
      dcf: d.dcf
        ? {
            taxa: d.dcf.ratePct,
            valor_presente: d.dcf.result.presentValue,
            nominal: d.dcf.result.nominal,
            primeiro_mes: d.dcf.result.firstMonth,
            ultimo_mes: d.dcf.result.lastMonth,
            meses: d.dcf.result.months.length,
            sensibilidade: d.dcf.sensitivity.map((s) => ({
              taxa: s.ratePct,
              valor_presente: s.presentValue,
            })),
          }
        : null,
      medicoes: d.measurements.map((m) => ({
        data: m.date,
        obra_pct: m.constructionPct,
        vendas_pct: m.salesPct,
        receita_acumulada: m.accumulatedRevenue,
        custo_acumulado: m.accumulatedCost,
      })),
      fluxo: d.flowLines.map((row) => ({
        mes: row.month,
        evento: row.event,
        valores: Object.fromEntries(
          FLOW_RUBRIC_IDS.map((id) => [id, row[LEGACY_FLOW_COLUMNS[id]]]),
        ),
      })),
      ajustes: d.adjustments.map((a) => ({
        mes: a.month,
        rubrica: rubricIdOf(a.rubric),
        valor: a.value,
        base_agora: a.baseValueNow,
        base_quando_ajustou: a.baseValueThen,
        planilha_mudou: a.baseChanged,
        motivo: a.reason,
        ajustado_por: a.recordedByName,
        ajustado_em: a.knownFrom,
      })),
      socios: d.owners.map((o) => ({
        instrumento_id: o.instrumentId,
        nome: o.name,
        percentual: o.pct,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getOrganogram: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ContextQuery;
    const o = await equityReadService.organogram(query.data ?? today(), knownAt(query));
    res.json({
      raizes: o.roots.map(organogramNodeOf),
      degraus_sem_percentual: o.stepsWithoutPct,
    });
  } catch (error) {
    next(error);
  }
};

/* --------------------------------------------- books --------------------------------------------- */

export const listProjectsForBooks: RequestHandler = async (_req, res, next) => {
  try {
    const projects = await equityReadService.projectsWithFlow();
    res.json({
      empreendimentos: projects.map((p) => ({ id: p.instrumentId, nome: p.name })),
    });
  } catch (error) {
    next(error);
  }
};

export const listBooks: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as ContextQuery;
    const books = await equityBookService.list(query.data ?? today(), knownAt(query));
    res.json({
      books: books.map((b) => ({
        id: b.id,
        nome: b.name,
        observacoes: b.notes,
        empreendimentos: b.projects,
        vigente_desde: day(b.validFrom),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getBook: RequestHandler<BookParams> = async (req, res, next) => {
  try {
    const query = req.query as unknown as ContextQuery;
    const book = await equityBookService.get(req.params.id, query.data ?? today(), knownAt(query));
    res.json({
      book: {
        id: book.id,
        nome: book.name,
        observacoes: book.notes,
        vigente_desde: day(book.validFrom),
        alocacoes: book.allocations.map((a) => ({
          empreendimento_id: a.instrumentId,
          nome: a.name,
          fatia: a.stakePct,
        })),
        // O book não é posição: é um cenário de alocação sobre fluxos de 100% do projeto.
        natureza: 'cenario_de_alocacao',
        resultado: book.result ? bookResultOf(book.result) : null,
        historico: book.history.map((h) => ({
          id: h.id,
          nome: h.name,
          empreendimentos: h.allocations,
          vigente_desde: day(h.validFrom),
          vigente_ate: day(h.validTo),
          conhecido_desde: h.knownFrom.toISOString(),
          registrado_por: h.recordedBy,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

const toAllocations = (items: CreateBookBody['alocacoes']) =>
  items.map((a) => ({ instrumentId: a.empreendimento_id, stakePct: a.fatia }));

export const postBook: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as CreateBookBody;
    const id = await equityBookService.create(
      { name: body.nome, notes: body.observacoes, allocations: toAllocations(body.alocacoes) },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const patchBook: RequestHandler<BookParams> = async (req, res, next) => {
  try {
    const body = req.body as UpdateBookBody;
    await equityBookService.update(
      req.params.id,
      {
        name: body.nome,
        notes: body.observacoes,
        allocations: body.alocacoes ? toAllocations(body.alocacoes) : undefined,
      },
      body.vigente_desde ?? null,
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const endBook: RequestHandler<BookParams> = async (req, res, next) => {
  try {
    await equityBookService.end(req.params.id, actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const putFlowAdjustment: RequestHandler<ProjectParams> = async (req, res, next) => {
  try {
    const body = req.body as AdjustFlowBody;
    await equityAdjustmentService.adjust(
      {
        instrumentId: req.params.id,
        month: body.mes,
        rubric: rubricKeyOf(body.rubrica),
        value: body.valor,
        reason: body.motivo,
      },
      actor(req),
    );
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const deleteFlowAdjustment: RequestHandler<ReleaseFlowParams> = async (req, res, next) => {
  try {
    await equityAdjustmentService.release({
      instrumentId: req.params.id,
      month: req.params.mes,
      rubric: rubricKeyOf(req.params.rubrica),
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
