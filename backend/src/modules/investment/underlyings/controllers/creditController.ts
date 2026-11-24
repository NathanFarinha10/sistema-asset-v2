import type { RequestHandler } from 'express';

import type { ExecutionStatus, ExecutionStep } from '../utils/execution';
import type { CreditDetail, CreditSummary, CreditTotals } from '../utils/creditView';
import type { CreditParams, CreditQuery } from '../schemas/creditSchemas';
import { creditReadService } from '../services/creditReadService';

/**
 * Operação › Lastros: leitura das CCIs (pacote gestao-de-ccis). O contrato externo é em português
 * `snake_case`; a conversão dos motores (em inglês) é feita aqui.
 */

const knownAt = (query: CreditQuery) =>
  query.conhecido ? new Date(`${query.conhecido}T23:59:59.999Z`) : new Date();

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

const detailOf = (c: CreditDetail) => ({
  ...summaryOf(c),
  valor_emissao: c.issuedAmount,
  finalidade: c.purpose,
  behavior: c.behavior,
  detalhes: c.details,
  fluxo_execucao: c.flow.map(stepOf),
  marcos_execucao: c.markers.map((m) => ({
    id: m.id,
    etapa: m.stage,
    data: m.date,
    nota: m.note,
  })),
});

export const listCredits: RequestHandler = async (req, res, next) => {
  try {
    const { items, totals } = await creditReadService.list(knownAt(req.query as CreditQuery));
    res.json({ totais: totalsOf(totals), lastros: items.map(summaryOf) });
  } catch (error) {
    next(error);
  }
};

export const getCredit: RequestHandler = async (req, res, next) => {
  try {
    const { id } = req.params as unknown as CreditParams;
    const { credit, history, corrections } = await creditReadService.detail(
      id,
      knownAt(req.query as CreditQuery),
    );
    res.json({
      lastro: detailOf(credit),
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
