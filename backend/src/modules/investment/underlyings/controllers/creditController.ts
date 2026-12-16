import type { RequestHandler } from 'express';

import { env } from '@shared/config/env';
import { pendingApprovalKeys } from '@shared/database/approvalRequests';
import { hasCapability } from '@shared/domain/capabilities';

import { getManagerScope } from '../../../../api/middlewares';

import { ANALYSIS_REQUEST } from '../services/creditDecisionService';
import type { CreditAssessment, CreditAssessmentItem } from '../utils/creditAssessment';
import type { DelinquencyPoint } from '../utils/creditSeries';
import { stageLabel, type ExecutionStatus, type ExecutionStep } from '../utils/execution';
import type { CreditDetail, CreditSummary, CreditTotals } from '../utils/creditView';
import type { RunRow } from '../repositories/creditAssessmentRepository';
import type {
  AssessmentBody,
  CreditParams,
  CreditQuery,
  RunsQuery,
  SimulationBody,
} from '../schemas/creditSchemas';
import type { Scenario } from '../utils/creditIndicators';
import { creditAssessmentService } from '../services/creditAssessmentService';
import { creditReadService, type AssessmentMeta } from '../services/creditReadService';

/**
 * Gestão › Monitoramento › CCIs: leitura das CCIs e o motor de crédito (pacote gestao-de-ccis). O contrato
 * externo é em português `snake_case`; a conversão dos motores (em inglês) é feita aqui.
 */

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const knownAt = (query: CreditQuery) =>
  query.conhecido ? new Date(`${query.conhecido}T23:59:59.999Z`) : new Date();

/* ------------------------------------------ conversores ------------------------------------------ */

const executionOf = (e: ExecutionStatus) => ({
  ciclo: e.cycle,
  ciclo_rotulo: e.cycleLabel,
  etapa: e.stage,
  etapa_rotulo: e.stageLabel,
  dias_na_etapa: e.days,
  meta_dias: e.targetDays,
  dias_acima_da_meta: e.overBy,
  fora_do_fluxo: e.outsideFlow,
});

const stepOf = (s: ExecutionStep) => ({
  etapa: s.key,
  rotulo: s.label,
  indice: s.index,
  estado: s.state,
  desde: s.since,
  dias: s.days,
  meta_dias: s.targetDays,
  acima_da_meta: s.overTarget,
});

/** O rating e a provisão de uma CCI, como a execução gravada os guardou. */
const assessmentOf = (a: CreditAssessmentItem) => ({
  rating: {
    nota: a.rating.score,
    calculado: a.rating.rating,
    publicado: a.rating.published,
    comite: a.rating.manual,
    grau: a.rating.grade,
    cobertura: a.rating.coverage,
    preliminar: a.rating.preliminary,
    default_declarado: a.rating.declaredDefault,
    spread_bps: a.rating.spreadBps,
    tetos: a.rating.ceilings.map((c) => ({ rating: c.rating, motivo: c.reason })),
    pilares: a.rating.pillars.map((p) => ({
      id: p.id,
      nome: p.name,
      peso: p.weight,
      nota: p.score,
      criterios: p.criteria.map((c) => ({
        id: c.id,
        nome: c.name,
        peso: c.weight,
        nota: c.score,
      })),
    })),
  },
  ltv: a.ltv,
  provisao: {
    faixa: a.provision.bandId,
    percentual: a.provision.pct,
    dias_usados: a.provision.days,
    dias_proprios: a.provision.ownDays,
    valor: a.provision.amount,
    arrastada: a.provision.dragged,
    efeito_do_arrasto: a.provision.dragEffect,
  },
  elegivel: a.eligible,
});

const metaOf = (m: AssessmentMeta) => ({
  execucao_id: m.runId,
  data_referencia: m.referenceDate,
  criada_em: m.createdAt,
  metodologia: m.methodologyLabel,
  entradas_hash: m.inputsHash,
});

const summaryOf = (c: CreditSummary) => ({
  id: c.id,
  nome: c.name,
  codigos: { cetip: c.codes.cetip, servicer: c.codes.servicer },
  veiculo: c.vehicle
    ? {
        id: c.vehicle.id || null,
        nome: c.vehicle.name,
        fundo_id: c.vehicle.fundId,
        fundo_nome: c.vehicle.fundName,
      }
    : null,
  data_base: c.dataBase,
  fonte: c.source,
  devedor: c.debtorName,
  saldo_devedor: c.balance,
  valor_garantia: c.collateralValue,
  valor_inadimplente: c.overdueAmount,
  dias_atraso: c.daysPastDue,
  parcelas_pagas: c.paidInstallments,
  parcelas_total: c.totalInstallments,
  taxa: c.rate,
  indexador: c.indexer,
  duration: c.duration,
  vencimento: c.maturity,
  emissao: c.issuedMonth,
  amortizacao: c.amortization,
  campos_corrigidos: c.correctedFields,
  execucao: executionOf(c.execution),
});

const totalsOf = (t: CreditTotals) => ({
  ccis: t.count,
  saldo_devedor: t.balance,
  com_garantia: t.withCollateral,
  valor_garantia: t.collateralValue,
  com_valor_vencido: t.withOverdue,
  valor_inadimplente: t.overdueAmount,
  em_execucao: t.inExecution,
});

/** O documento do devedor é dado pessoal: só quem gerencia crédito o vê (o resto do `details` é aberto). */
const canSeePersonalData = (req: Parameters<RequestHandler>[0]) =>
  env.authDisabled || hasCapability(req.auth?.permissions ?? [], 'gerir_credito', req.auth?.userId);

const publicDetails = (details: Record<string, unknown>, personal: boolean) =>
  personal
    ? details
    : Object.fromEntries(Object.entries(details).filter(([key]) => key !== 'debtorDocument'));

const collateralOf = (c: CreditDetail['collateral']) => ({
  tem_retencao: c.hasRetention,
  colateral_inicial: c.initial,
  colateral_retido: c.retained,
  ltv_alvo: c.targetLtv,
  janela_meses: c.reviewMonths,
  proxima_reavaliacao: c.nextReview,
  necessario: c.required,
  excedente: c.releasable,
  ltv_do_imovel: c.propertyLtv,
  ltv_com_colateral: c.effectiveLtv,
  ltv_venda_forcada: c.forcedSaleLtv,
  desagio_venda_forcada: c.forcedSaleDiscount,
  repasses: c.lines.map((l) => ({
    id: l.id,
    data: l.date,
    valor: l.amount,
    nota: l.note,
    saldo: l.balance,
  })),
});

const propertyOf = (p: CreditDetail['collateral']['property']) => ({
  valor_venda_forcada: p.forcedSaleValue,
  data_laudo: p.appraisalDate,
  uf: p.state,
  localizacao: p.location,
  tipologia: p.typology,
  area_m2: p.areaM2,
  pasta_url: p.folderUrl,
});

const detailOf = (c: CreditDetail, personal: boolean) => ({
  ...summaryOf(c),
  valor_emissao: c.issuedAmount,
  finalidade: c.purpose,
  behavior: c.behavior,
  detalhes: publicDetails(c.details, personal),
  documento_devedor:
    personal && typeof c.details.debtorDocument === 'string' ? c.details.debtorDocument : null,
  colateral: collateralOf(c.collateral),
  imovel: propertyOf(c.collateral.property),
  fluxo_execucao: c.flow.map(stepOf),
  marcos_execucao: c.markers.map((m) => ({
    id: m.id,
    etapa: m.stage,
    etapa_rotulo: stageLabel(m.stage),
    data: m.date,
    nota: m.note,
  })),
});

/** O resumo da carteira de uma execução: indicadores, provisão, concentração e distribuição. */
const runSummaryOf = (s: CreditAssessment['summary']) => ({
  data_base: s.dataBase,
  data_base_divergente: s.divergentDataBase,
  indicadores: {
    ccis: s.kpis.count,
    saldo_devedor: s.kpis.balance,
    garantia_total: s.kpis.collateral,
    ltv_da_carteira: s.kpis.ltv,
    ltv_das_com_garantia: s.kpis.ltvCovered,
    provisao: s.kpis.provision,
    provisao_percentual: s.kpis.provisionPct,
    saldo_liquido: s.kpis.netBalance,
    saldo_com_atraso_pct: s.kpis.pctPastDue,
    saldo_acima_de_90_dias_pct: s.kpis.pctOver90,
    ccis_com_valor_vencido: s.kpis.overdueCount,
    valor_inadimplente: s.kpis.overdueAmount,
    valor_inadimplente_pct: s.kpis.pctOverdue,
    duration_media: s.kpis.durationAvg,
    taxa_media: s.kpis.rateAvg,
    elegiveis: s.kpis.eligibleCount,
    valor_elegivel: s.kpis.eligibleAmount,
    valor_inelegivel: s.kpis.ineligibleAmount,
  },
  provisao: {
    saldo_devedor: s.provision.balance,
    provisao: s.provision.provision,
    provisao_sem_arrasto: s.provision.provisionWithoutDrag,
    efeito_do_arrasto: s.provision.dragEffect,
    percentual: s.provision.pct,
    liquido: s.provision.net,
    arrastadas: s.provision.dragged,
    por_faixa: s.provision.byBand.map((b) => ({
      faixa: b.bandId,
      ccis: b.count,
      saldo_devedor: b.balance,
      provisao: b.provision,
      percentual_efetivo: b.effectivePct,
    })),
  },
  concentracao_5_maiores_pct: s.concentrationTop5,
  distribuicao_de_rating: s.ratingDistribution,
  ratings_preliminares: s.preliminaryCount,
});

const runOf = (run: RunRow) => ({
  id: run.id,
  data_referencia: run.referenceDate,
  conhecido_em: run.knownAt,
  criada_em: run.createdAt,
  criada_por: run.createdBy,
  metodologia: { id: run.methodologyVersionId, versao: run.methodologyLabel },
  motores: run.engineVersions,
  entradas_hash: run.inputsHash,
});

/* ------------------------------------------- handlers ------------------------------------------- */

export const listCredits: RequestHandler = async (req, res, next) => {
  try {
    const { items, totals, run } = await creditReadService.list(
      knownAt(req.query as CreditQuery),
      undefined,
      await getManagerScope(req),
    );
    res.json({
      totais: totalsOf(totals),
      execucao: run ? metaOf(run) : null,
      lastros: items.map((item) => ({
        ...summaryOf(item),
        avaliacao: item.assessment ? assessmentOf(item.assessment) : null,
        // Sem confirmar: a servicer deixou de trazer a CCI e o analista ainda não decidiu.
        confirmada_no_arquivo_mais_recente: !item.unconfirmed,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getCredit: RequestHandler = async (req, res, next) => {
  try {
    const { id } = req.params as unknown as CreditParams;
    const { credit, history, corrections, assessment, unconfirmed, pendencies, analysisHistory } =
      await creditReadService.detail(
        id,
        knownAt(req.query as CreditQuery),
        undefined,
        await getManagerScope(req),
      );
    const open = await pendingApprovalKeys(ANALYSIS_REQUEST);
    const prefix = `credito:${id}:`;
    res.json({
      lastro: {
        ...detailOf(credit, canSeePersonalData(req)),
        confirmada_no_arquivo_mais_recente: !unconfirmed,
      },
      decisoes: {
        vigentes: credit.decisions
          .filter((d) => !d.cleared)
          .map((d) => ({ tipo: d.kind, criterio: d.key || null, valor: d.value })),
        historico: analysisHistory.map((d) => ({
          id: d.id,
          tipo: d.kind,
          criterio: d.key || null,
          valor: d.cleared ? null : d.value,
          limpa: d.cleared,
          motivo: d.reason,
          fonte: d.source,
          valida_desde: d.validFrom,
          registrada_em: d.knownFrom,
          substituida_em: d.knownTo,
          registrada_por: d.recordedBy,
          aprovada_por: d.approvedBy,
        })),
        pedidos_abertos: [...open.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .map(([key, pedidoId]) => {
            const [kind, ...rest] = key.slice(prefix.length).split(':');
            return { tipo: kind, criterio: rest.join(':') || null, pedido_id: pedidoId };
          }),
      },
      avaliacao: assessment
        ? { execucao: metaOf(assessment.run), ...assessmentOf(assessment.item) }
        : null,
      identificadores: credit.identifiers.map((i) => ({
        tipo: i.kind,
        valor: i.value,
        fonte: i.source,
      })),
      pendencias: pendencies.map((p) => ({
        id: p.id,
        tipo: p.kind,
        titulo: p.title,
        descricao: p.description,
        prazo: p.dueDate,
        situacao: p.status,
        aberta_em: p.createdAt,
      })),
      correcoes: corrections.map((c) => ({
        campo: c.field,
        valor: c.value,
        motivo: c.reason,
        fonte: c.source,
      })),
      historico: history.map((h) => ({
        id: h.id,
        data_base: h.dataBase,
        fonte: h.source,
        saldo_devedor: h.balance,
        dias_atraso: h.daysPastDue,
        conhecido_desde: h.knownFrom,
        conhecido_ate: h.knownTo,
        lote_id: h.batchId,
      })),
    });
  } catch (error) {
    next(error);
  }
};

const pointOf = (p: DelinquencyPoint) => ({
  mes: p.month,
  data_base: p.dataBase,
  ccis: p.count,
  saldo_devedor: p.balance,
  acima_de_30_dias_pct: p.p30,
  acima_de_60_dias_pct: p.p60,
  acima_de_90_dias_pct: p.p90,
  valor_inadimplente: p.overdueAmount,
  valor_inadimplente_pct: p.pctOverdue,
});

export const getSeries: RequestHandler = async (req, res, next) => {
  try {
    const { all, vehicles } = await creditReadService.series(
      knownAt(req.query as CreditQuery),
      await getManagerScope(req),
    );
    res.json({
      carteira: all.points.map(pointOf),
      veiculos: vehicles.map((v) => ({ nome: v.vehicle, pontos: v.points.map(pointOf) })),
    });
  } catch (error) {
    next(error);
  }
};

export const postSimulation: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as SimulationBody;
    const { methodologyLabel, simulation, scales } = await creditAssessmentService.simulate(
      body.cenarios,
      new Date(),
      await getManagerScope(req),
    );
    const scenarioOf = (s: Scenario | null) =>
      s
        ? { faixa: s.band.id, rotulo: s.band.label, percentual: s.pct, provisao: s.provision }
        : null;
    res.json({
      metodologia: methodologyLabel,
      saldo_devedor: simulation.balance,
      provisao_atual: simulation.currentProvision,
      provisao_simulada: simulation.simulatedProvision,
      diferenca: simulation.delta,
      grupos_simulados: simulation.simulatedCount,
      grupos: simulation.lines.map((line) => ({
        chave: line.group.key,
        devedor: line.group.debtor,
        veiculo: line.group.vehicle || null,
        ccis: line.group.count,
        saldo_devedor: line.group.balance,
        dias_de_atraso: line.group.days,
        atual: scenarioOf(line.current),
        simulado: scenarioOf(line.simulated),
        diferenca: line.delta,
        faixas: (scales.get(line.group.key) ?? []).map((band) => ({
          id: band.id,
          rotulo: band.label,
          percentual: band.pct,
        })),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getMethodology: RequestHandler = async (req, res, next) => {
  try {
    const m = await creditAssessmentService.methodology(knownAt(req.query as CreditQuery));
    const c = m.configuration;
    res.json({
      id: m.id,
      versao: m.label,
      descricao: m.description,
      fonte: m.source,
      vigente_desde: m.validFrom,
      cobertura_minima: c.methodology.minimumCoverage,
      elegibilidade: {
        atraso_maximo_dias: c.methodology.eligibility.maxDaysPastDue,
        ltv_maximo: c.methodology.eligibility.maxLtv,
      },
      arrasto_por_veiculo: c.contagionByVehicle,
      pilares: c.methodology.pillars.map((p) => ({
        id: p.id,
        nome: p.name,
        peso: p.weight,
        criterios: p.criteria.map((k) => ({
          id: k.id,
          nome: k.name,
          peso: k.weight,
          tipo: k.type,
          descricao: k.description ?? null,
          niveis: (k.levels ?? []).map((n) => ({ nota: n.score, descricao: n.description })),
        })),
      })),
      bandas: c.methodology.bands.map((b) => ({
        minimo: b.min,
        rating: b.rating,
        rotulo: b.label,
        grau: b.grade,
        spread_bps: c.methodology.spreads[b.rating] ?? null,
      })),
      curvas: c.methodology.curves,
      tetos: c.methodology.ceilings.map((t) => ({
        grupo: t.group,
        metrica: t.metric,
        operador: t.operator,
        valor: t.value ?? null,
        rating: t.rating,
        motivo: t.reason,
        forca_o_rating: t.forced ?? false,
      })),
      regua_de_provisao: c.pddScale.map((f) => ({
        id: f.id,
        de_dias: f.min,
        ate_dias: f.max,
        rotulo: f.label,
        percentual: f.pct,
      })),
      reguas_por_veiculo: Object.fromEntries(
        Object.entries(c.vehicleScales).map(([name, s]) => [
          name,
          { sem_provisao: s.noProvision ?? false, percentuais: s.pcts ?? null },
        ]),
      ),
    });
  } catch (error) {
    next(error);
  }
};

export const runAssessment: RequestHandler = async (req, res, next) => {
  try {
    const body = req.body as AssessmentBody;
    const { run, existed } = await creditAssessmentService.run(
      actor(req),
      { referenceDate: body.data_referencia },
      new Date(),
      await getManagerScope(req),
    );
    res.status(existed ? 200 : 201).json({
      ja_existia: existed,
      execucao: runOf(run),
      resumo: runSummaryOf(run.summary),
    });
  } catch (error) {
    next(error);
  }
};

export const getLatestAssessment: RequestHandler = async (req, res, next) => {
  try {
    const latest = await creditAssessmentService.latestInScope(await getManagerScope(req));
    if (!latest) {
      res.json({ execucao: null, resumo: null, lastros: [] });
      return;
    }
    res.json({
      execucao: runOf(latest.run),
      // O resumo soma a casa inteira: só chega a quem vê todas as gestoras.
      resumo: latest.summary ? runSummaryOf(latest.summary) : null,
      lastros: latest.results.map((item) => ({
        id: item.instrumentId,
        codigo: item.code,
        ...assessmentOf(item),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const listAssessments: RequestHandler = async (req, res, next) => {
  try {
    const { limite } = req.query as unknown as RunsQuery;
    const runs = await creditAssessmentService.list(limite, await getManagerScope(req));
    res.json({
      execucoes: runs.map((run) => ({
        id: run.id,
        data_referencia: run.referenceDate,
        criada_em: run.createdAt,
        metodologia: run.methodologyLabel,
        motores: run.engineVersions,
        resumo: runSummaryOf(run.summary),
      })),
    });
  } catch (error) {
    next(error);
  }
};
