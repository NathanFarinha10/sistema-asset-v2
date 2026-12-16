import type { RequestHandler } from 'express';

import { asOfFromDates } from '@shared/database/bitemporal';
import { dayInSaoPaulo } from '@shared/domain/calendar';

import { getManagerScope } from '../../../../api/middlewares';
import type {
  AdvanceProposalBody,
  CreateProposalBody,
  DebtBody,
  EndLeaseBody,
  InstallmentBody,
  LeaseBody,
  LawsuitBody,
  LedgerBody,
  OverviewQuery,
  PremisesBody,
  StatusBody,
  RecurringBody,
  SaleBody,
} from '../schemas/realEstateSchemas';
import { realEstateService } from '../services/realEstateService';
import { COMMERCIAL_STATES, type NoteKind } from '../types/realEstate.types';
import { FINANCE_VERSION, type Finance } from '../utils/realEstateFinance';
import type { CommercialView, Proposal } from '../utils/realEstateFlow';
import { LEDGER_VERSION } from '../utils/realEstateLedger';

const userId = (req: { auth?: { userId?: string } }) => req.auth?.userId ?? null;

const presentProposal = (p: Proposal) => ({
  id: p.id,
  imovel_id: p.instrumentId,
  cliente: p.client,
  corretor: p.broker,
  valor: p.value,
  forma_pagamento: p.paymentMethod,
  entrada: p.down,
  parcelas: p.installments,
  validade: p.validUntil,
  nota: p.note,
  etapa: p.stage,
  criada_em: p.createdOn,
  vencida: p.expired,
  motivo_da_recusa: p.recusedReason,
  historico: p.history.map((h) => ({ etapa: h.stage, em: h.on, nota: h.note })),
});

const presentSale = (sale: CommercialView['sale']) =>
  sale
    ? { fato_id: sale.eventId, data: sale.date, preco: sale.price, comprador: sale.buyer }
    : null;

const presentLease = (lease: CommercialView['lease']) =>
  lease
    ? {
        fato_id: lease.eventId,
        inquilino: lease.tenant,
        aluguel: lease.rent,
        inicio: lease.start,
        fim_previsto: lease.plannedEnd,
        nota: lease.note,
      }
    : null;

const presentManual = (manual: CommercialView['manual']) =>
  manual
    ? {
        fato_id: manual.eventId,
        justificativa: manual.justification,
        data: manual.date,
      }
    : null;

const presentFinance = (f: Finance) => ({
  versao: FINANCE_VERSION,
  premissas: {
    data_aquisicao: f.premises.acquisitionDate,
    valor_aquisicao: f.premises.acquisitionValue,
    valor_contabil: f.premises.bookValue,
    valor_mercado: f.premises.marketValue,
    preco_pedido: f.premises.askingPrice,
    comissao_pct: f.premises.commissionPct,
    valor_liquido_fundo: f.premises.netToFund,
    data_estoque: f.premises.stockDate,
    data_desligamento: f.premises.exitDate,
    retomado: f.premises.retaken,
  },
  despesas_recorrentes: f.recurring.map((r) => ({
    id: r.eventId,
    descricao: r.description,
    valor: r.amount,
    periodicidade: r.periodicity,
    pago_pelo_fundo: r.paidByFund,
    valor_mensal: r.monthly,
  })),
  debitos: f.debts.map((d) => ({
    id: d.eventId,
    descricao: d.description,
    valor: d.amount,
    situacao: d.situation,
    vencimento: d.dueDate,
    desde: d.since,
  })),
  parcelas: f.installments.map((i) => ({
    id: i.eventId,
    descricao: i.description,
    valor: i.amount,
    quantidade: i.count,
    periodicidade: i.periodicity,
    primeiro_vencimento: i.firstDue,
    ultimo_vencimento: i.lastDue,
    total: i.total,
  })),
  demandas: f.lawsuits.map((l) => ({
    id: l.eventId,
    tipo: l.kind,
    descricao: l.description,
    papel: l.role,
    situacao: l.status,
    numero: l.number,
    vara: l.court,
    valor_da_causa: l.claimValue,
    distribuicao: l.filedOn,
    desde: l.since,
  })),
  metricas: {
    valor_liquido_fundo: f.metrics.netToFund,
    custo_total: f.metrics.totalCost,
    roi: f.metrics.roi,
    excedente: f.metrics.surplus,
    lucro_projetado: f.metrics.projectedProfit,
    dias_em_estoque: f.metrics.daysInStock,
    carrego_mensal: f.metrics.monthlyCarry,
    debitos_em_aberto: f.metrics.openDebts,
    total_do_fluxo: f.metrics.installmentsTotal,
  },
});

/** A visão dos imóveis: o que a carteira conta e o estado comercial que os fatos dão. */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const now = new Date();
    const today = dayInSaoPaulo(now);
    const date = query.data ?? today;
    const asOf = asOfFromDates(date, query.conhecido, now);
    const { view, rows, fundNames } = await realEstateService.overview({
      date,
      knownAt: asOf.knownAt,
      today,
      scope: await getManagerScope(req),
    });
    const byState = Object.fromEntries(COMMERCIAL_STATES.map((s) => [s, 0])) as Record<
      string,
      number
    >;
    for (const { view: commercial } of rows) byState[commercial.state] += 1;
    const sum = (pick: (f: Finance) => number | null) =>
      rows.reduce((total, r) => total + (pick(r.finance) ?? 0), 0);
    res.json({
      data: date,
      versao: view.methodVersion,
      resumo: {
        imoveis: view.summary.properties,
        na_carteira: view.summary.inPortfolio,
        fora_da_carteira: view.summary.outOfPortfolio,
        nunca_em_carteira: view.summary.neverInPortfolio,
        sem_matricula: view.summary.withoutRegistration,
        valor: view.summary.value,
        por_estado: byState,
        propostas_abertas: rows.reduce((total, r) => total + r.view.openProposals, 0),
        carrego_mensal: sum((f) => f.metrics.monthlyCarry),
        debitos_em_aberto: sum((f) => f.metrics.openDebts),
        lucro_projetado: sum((f) => f.metrics.projectedProfit),
        imoveis_sem_preco: rows.filter((r) => r.finance.metrics.netToFund === null).length,
      },
      empreendimentos: view.developments.map((d) => ({
        empreendimento: d.development,
        imoveis: d.properties,
        na_carteira: d.inPortfolio,
        valor: d.value,
      })),
      imoveis: rows.map(({ row, view: commercial, finance }) => ({
        id: row.instrumentId,
        nome: row.name,
        empreendimento: row.development,
        torre: row.tower,
        unidade: row.unit,
        matricula: row.registration,
        cartorio: row.registry,
        situacao: row.situation,
        estado: commercial.state,
        vendido_por: commercial.soldBy,
        estado_manual: presentManual(commercial.manual),
        propostas_abertas: commercial.openProposals,
        venda: presentSale(commercial.sale),
        locacao: presentLease(commercial.lease),
        dias_em_estoque: finance.metrics.daysInStock,
        lucro_projetado: finance.metrics.projectedProfit,
        carrego_mensal: finance.metrics.monthlyCarry,
        debitos_em_aberto: finance.metrics.openDebts,
        motivo_do_bloqueio: commercial.blockedReason,
        fundo_id: row.fundId,
        fundo_nome: row.fundId ? (fundNames.get(row.fundId) ?? null) : null,
        primeira_carteira: row.firstDate,
        valor_inicial: row.firstValue,
        ultima_carteira: row.lastDate,
        valor_atual: row.lastValue,
        variacao: row.valueChange,
        variacao_pct: row.valueChangePct,
      })),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * O que a carteira conta entra na linha do tempo sem ninguém registrar: a primeira aparição e, se o
 * imóvel saiu, a última. São fatos da carteira, não operações: não se estornam e não deduzem venda.
 */
function carteiraMilestones(row: {
  firstDate: string | null;
  firstValue: number | null;
  lastDate: string | null;
  lastValue: number | null;
  situation: string;
}) {
  const milestone = (
    id: string,
    tipo: string,
    rotulo: string,
    data: string,
    valor: number | null,
  ) => ({
    id,
    tipo,
    rotulo,
    data,
    registrado_em: `${data}T00:00:00.000Z`,
    proposta_id: null as string | null,
    detalhes: { valor } as Record<string, unknown>,
    estornado: false,
    motivo_do_estorno: null as string | null,
    registrado_por: null as string | null,
    aprovado_por: null as string | null,
  });
  return [
    ...(row.firstDate
      ? [
          milestone(
            'carteira-primeira',
            'carteira_primeira',
            'Entrou na carteira',
            row.firstDate,
            row.firstValue,
          ),
        ]
      : []),
    ...(row.situation === 'fora_da_carteira' && row.lastDate
      ? [
          milestone(
            'carteira-ultima',
            'carteira_ultima',
            'Última aparição na carteira',
            row.lastDate,
            row.lastValue,
          ),
        ]
      : []),
  ];
}

/** O imóvel: estado, propostas e linha do tempo de fatos. */
export const getProperty: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await realEstateService.detail(req.params.id);
    res.json({
      imovel: {
        id: d.row.instrumentId,
        nome: d.row.name,
        empreendimento: d.row.development,
        torre: d.row.tower,
        unidade: d.row.unit,
        matricula: d.row.registration,
        cartorio: d.row.registry,
        situacao: d.row.situation,
        estado: d.view.state,
        vendido_por: d.view.soldBy,
        estado_manual: presentManual(d.view.manual),
        propostas_abertas: d.view.openProposals,
        motivo_do_bloqueio: d.view.blockedReason,
        venda: presentSale(d.view.sale),
        locacao: presentLease(d.view.lease),
        fundo_nome: d.fundName,
        primeira_carteira: d.row.firstDate,
        valor_inicial: d.row.firstValue,
        ultima_carteira: d.row.lastDate,
        valor_atual: d.row.lastValue,
        variacao_pct: d.row.valueChangePct,
      },
      propostas: d.proposals.map(presentProposal),
      linha_do_tempo: [
        ...carteiraMilestones(d.row),
        ...d.timeline.map((t) => ({
          id: t.event.id,
          tipo: t.event.kind,
          rotulo: t.label,
          data: t.event.occurredOn,
          registrado_em: t.event.recordedAt,
          proposta_id: t.event.proposalId,
          detalhes: t.event.data,
          estornado: t.reversed,
          motivo_do_estorno:
            typeof t.reversal?.data.motivo === 'string' ? t.reversal.data.motivo : null,
          registrado_por: t.by,
          aprovado_por: t.approvedBy,
        })),
      ].sort(
        (a, b) =>
          (b.data ?? b.registrado_em.slice(0, 10)).localeCompare(
            a.data ?? a.registrado_em.slice(0, 10),
          ) || b.registrado_em.localeCompare(a.registrado_em),
      ),
    });
  } catch (error) {
    next(error);
  }
};

/** As despesas, os custos e as receitas realizados do imóvel, com o fluxo de caixa por mês. */
export const getLedger: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await realEstateService.ledger(req.params.id);
    res.json({
      imovel: { id: req.params.id, nome: d.name },
      versao: LEDGER_VERSION,
      lancamentos: d.entries.map((e) => ({
        id: e.eventId,
        data: e.date,
        tipo: e.kind,
        categoria: e.category,
        descricao: e.description,
        valor: e.amount,
        nota: e.note,
        registrado_em: e.recordedAt,
        registrado_por: e.by,
        estornado: e.reversed,
        motivo_do_estorno: e.reversalReason,
      })),
      fluxo: {
        meses: d.flow.months.map((m) => ({
          mes: m.month,
          receitas: m.receitas,
          despesas: m.despesas,
          custos: m.custos,
          saldo: m.balance,
          acumulado: m.accumulated,
        })),
        total_receitas: d.flow.totalReceitas,
        total_despesas: d.flow.totalDespesas,
        total_custos: d.flow.totalCustos,
        saldo: d.flow.balance,
        saida_media_mensal: d.flow.averageMonthlyOutflow,
        por_categoria: d.flow.byCategory.map((c) => ({
          categoria: c.category,
          tipo: c.kind,
          total: c.total,
        })),
        primeiro_mes: d.flow.first,
        ultimo_mes: d.flow.last,
      },
    });
  } catch (error) {
    next(error);
  }
};

/** A ficha financeira: premissas, despesas recorrentes, débitos, fluxo a receber e métricas. */
export const getFinance: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await realEstateService.finance(req.params.id);
    res.json({ imovel: { id: req.params.id, nome: d.name }, ...presentFinance(d.finance) });
  } catch (error) {
    next(error);
  }
};

const created =
  <B>(run: (id: string, body: B, by: string | null) => Promise<{ eventId: string }>) =>
  (key: string): RequestHandler<{ id: string }> =>
  async (req, res, next) => {
    try {
      const r = await run(req.params.id, req.body as B, userId(req));
      res.status(201).json({ [key]: { id: r.eventId } });
    } catch (error) {
      next(error);
    }
  };

export const postStatus = created<StatusBody>((id, b, by) =>
  realEstateService.setStatus(id, b, by),
)('estado_manual');
export const postLease = created<LeaseBody>((id, b, by) =>
  realEstateService.registerLease(id, b, by),
)('locacao');
export const postEndLease = created<EndLeaseBody>((id, b, by) =>
  realEstateService.endLease(id, b, by),
)('fim_locacao');
export const postPremises = created<PremisesBody>((id, b, by) =>
  realEstateService.setPremises(id, b, by),
)('premissas');
export const postRecurring = created<RecurringBody>((id, b, by) =>
  realEstateService.addRecurring(id, b, by),
)('despesa_recorrente');
export const postDebt = created<DebtBody>((id, b, by) => realEstateService.addDebt(id, b, by))(
  'debito',
);
export const postInstallment = created<InstallmentBody>((id, b, by) =>
  realEstateService.addInstallment(id, b, by),
)('parcela');

export const postDebtSituation: RequestHandler<{ id: string; debtId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const r = await realEstateService.changeDebtSituation(
      req.params.id,
      req.params.debtId,
      (req.body as { situacao: string }).situacao,
      userId(req),
    );
    res.status(201).json({ situacao: { id: r.eventId } });
  } catch (error) {
    next(error);
  }
};

export const postLawsuit = created<LawsuitBody>((id, b, by) =>
  realEstateService.addLawsuit(id, b, by),
)('demanda');

export const postLawsuitStatus: RequestHandler<{ id: string; lawsuitId: string }> = async (
  req,
  res,
  next,
) => {
  try {
    const r = await realEstateService.changeLawsuitStatus(
      req.params.id,
      req.params.lawsuitId,
      (req.body as { situacao: string }).situacao,
      userId(req),
    );
    res.status(201).json({ situacao: { id: r.eventId } });
  } catch (error) {
    next(error);
  }
};

export const postLedger: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.addLedgerEntry(
      req.params.id,
      req.body as LedgerBody,
      userId(req),
    );
    res.status(201).json({ lancamento: { id: r.eventId } });
  } catch (error) {
    next(error);
  }
};

/** O funil: as propostas de todos os imóveis, as em curso primeiro. */
export const listProposals: RequestHandler = async (req, res, next) => {
  try {
    const query = req.query as unknown as OverviewQuery;
    const now = new Date();
    const today = dayInSaoPaulo(now);
    const date = query.data ?? today;
    const asOf = asOfFromDates(date, query.conhecido, now);
    const items = await realEstateService.proposals({
      date,
      knownAt: asOf.knownAt,
      today,
      scope: await getManagerScope(req),
    });
    res.json({
      propostas: items.map((i) => ({
        ...presentProposal(i.proposal),
        imovel_nome: i.propertyName,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const postProposal: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.createProposal(
      req.params.id,
      req.body as CreateProposalBody,
      userId(req),
    );
    res.status(201).json({ proposta: { id: r.proposalId } });
  } catch (error) {
    next(error);
  }
};

export const postAdvance: RequestHandler<{ proposalId: string }> = async (req, res, next) => {
  try {
    const body = req.body as AdvanceProposalBody;
    const r = await realEstateService.advanceProposal(
      req.params.proposalId,
      body.etapa,
      body.nota,
      userId(req),
    );
    // Aprovar abre pedido (202); as demais etapas se registram na hora (200).
    res
      .status(r.recorded ? 200 : 202)
      .json({ registrado: r.recorded, pedido: r.requestId ? { id: r.requestId } : null });
  } catch (error) {
    next(error);
  }
};

export const postRecuse: RequestHandler<{ proposalId: string }> = async (req, res, next) => {
  try {
    await realEstateService.recuseProposal(
      req.params.proposalId,
      (req.body as { motivo: string }).motivo,
      userId(req),
    );
    res.json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postSale: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.requestSale(req.params.id, req.body as SaleBody, userId(req));
    res.status(202).json({ pedido: { id: r.requestId } });
  } catch (error) {
    next(error);
  }
};

export const postBlock: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await realEstateService.block(
      req.params.id,
      (req.body as { justificativa: string }).justificativa,
      userId(req),
    );
    res.status(201).json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postUnblock: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await realEstateService.unblock(
      req.params.id,
      (req.body as { nota: string | null }).nota,
      userId(req),
    );
    res.status(201).json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postNote: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const body = req.body as { tipo: NoteKind; texto: string; data: string | null };
    await realEstateService.addNote(
      req.params.id,
      { kind: body.tipo, text: body.texto, date: body.data },
      userId(req),
    );
    res.status(201).json({ registrado: true });
  } catch (error) {
    next(error);
  }
};

export const postReverse: RequestHandler<{ eventId: string }> = async (req, res, next) => {
  try {
    const r = await realEstateService.reverse(
      req.params.eventId,
      (req.body as { motivo: string }).motivo,
      userId(req),
    );
    res
      .status(r.recorded ? 201 : 202)
      .json({ registrado: r.recorded, pedido: r.requestId ? { id: r.requestId } : null });
  } catch (error) {
    next(error);
  }
};
