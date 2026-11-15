import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/liquidityRepository';
import { addDays, estimateFromQuotas, projectCash, upcoming } from '../utils/cashProjection';
import {
  largestHolder,
  liquidationCurve,
  pressureReasons,
  redemptionCoverage,
  toPositions,
  type LiquidityProfile,
} from '../utils/liquidity';
import {
  CONVERSION_RULE_LABELS,
  DUE_BUSINESS_DAYS,
  LIQUIDITY_KIND_LABELS,
  LIQUIDITY_METHOD_VERSION,
  PRESSURE_REASON_LABELS,
  QUEUE_ORIGIN,
  STRESS_REDEMPTION_PCT,
  type RedemptionKind,
} from '../utils/policy';
import { redemptionHorizon, suggestDates, type DayCount } from '../utils/terms';

/**
 * Operação › Controle › Liquidez (pacote controle; decisões do usuário de 13/11/2026). Uma
 * escada só, a curva de desmonte por ativo; a cobertura de resgate do fundo aberto contra o
 * maior entre o stress e a fila; a projeção do caixa do passivo; o fundo sem condomínio ou sem
 * prazos abre pendência no backoffice em vez de virar fechado em silêncio. A execução é gravada
 * por fundo (o passivo é do fundo).
 */

const br = (iso: string) => iso.split('-').reverse().join('/');
const iso = (date: Date) => date.toISOString().slice(0, 10);
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const num = (value: { toString(): string } | null | undefined) =>
  value === null || value === undefined ? null : Number(value.toString());
const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrado.`, 404, { code });

/** Acima disto, os ativos lidos passam do PL da base: aviso (o arquivo traz o fundo inteiro). */
const OVERSIZE_PCT = 105;

type FundRow = repository.FundRow;
type Policy = Awaited<ReturnType<typeof repository.listPolicies>>[number];
type Redemption = Awaited<ReturnType<typeof repository.listRedemptions>>[number];

const dayCountOf = (value: string | null): DayCount | null =>
  value === 'uteis' || value === 'corridos' ? value : null;

/** O que falta no cadastro para a cobertura de resgate ser avaliada. */
function missingTerms(fund: FundRow): string[] {
  if (fund.condominium === null) return ['condomínio (aberto ou fechado)'];
  if (fund.condominium !== 'aberto') return [];
  const missing: string[] = [];
  if (fund.redemptionQuotaDays === null) missing.push('prazo de cotização do resgate');
  if (fund.redemptionSettlementDays === null) missing.push('prazo de liquidação do resgate');
  return missing;
}

const redemptionOut = (r: Redemption) => ({
  id: r.id,
  fundo_id: r.fundId,
  classe_id: r.classId,
  papel_id: r.personRoleId,
  tipo: r.kind,
  cliente: r.clientName,
  codigo_pco: r.pcoCode,
  data_do_pedido: r.requestDate ? iso(r.requestDate) : null,
  data_de_cotizacao: r.quotationDate ? iso(r.quotationDate) : null,
  data_de_liquidacao: iso(r.settlementDate),
  cotas: num(r.quotaCount),
  resgate_total: r.isTotal,
  valor: Number(r.amount),
  situacao: r.status,
  observacao: r.note,
  criado_em: r.createdAt.toISOString(),
  fechado_em: r.closedAt?.toISOString() ?? null,
  nota_do_fechamento: r.closeNote,
});

async function evaluate(input: {
  fund: FundRow;
  date: string;
  today: string;
  profiles: Map<string, LiquidityProfile>;
  policy: Policy | undefined;
  redemptions: Redemption[];
}) {
  const { fund, date, today, profiles, policy } = input;
  const loaded = await Promise.all(
    fund.classes.map((c) => repository.latestPortfolio(c.classId, date)),
  );
  const portfolios = loaded.filter((p): p is NonNullable<typeof p> => p !== null);
  if (portfolios.length === 0) return null;

  const baseDate = portfolios.map((p) => p.date).sort()[portfolios.length - 1];
  const netAssets = portfolios.reduce((s, p) => s + p.netAssets, 0);
  // A cota de uma classe do próprio fundo é passivo, não ativo: fica de fora.
  const all = portfolios.flatMap((p) => p.lines);
  const lines = all.filter((l) => l.exposure !== 'participacao_intra_fundo');
  const intraFund = all.length - lines.length;
  const instruments = await repository.instrumentInfos(lines.map((l) => l.instrumentId));
  const positions = toPositions(lines, instruments, profiles);
  const curve = liquidationCurve({ positions, netAssets, asOf: baseDate });

  const dayCount = dayCountOf(fund.termsDayCount);
  const horizonDays = redemptionHorizon({
    asOf: baseDate,
    quotaDays: fund.redemptionQuotaDays,
    settlementDays: fund.redemptionSettlementDays,
    dayCount,
  });
  const items = input.redemptions.map((r) => ({
    id: r.id,
    kind: r.kind as RedemptionKind,
    clientName: r.clientName,
    settlementDate: iso(r.settlementDate),
    amount: Number(r.amount),
    status: r.status as 'previsto' | 'liquidado' | 'cancelado',
  }));
  const queuedAmount =
    horizonDays === null
      ? 0
      : items
          .filter(
            (r) =>
              r.status === 'previsto' &&
              r.kind === 'resgate' &&
              r.settlementDate <= addDays(today, horizonDays),
          )
          .reduce((s, r) => s + Math.abs(r.amount), 0);
  // O maior cotista conhecido, do Passivo, na data da carteira.
  const holder = largestHolder(
    await repository.shareholderHoldings(fund.fundId, baseDate),
    portfolios.map((p) => ({
      classId: p.classId,
      quotaValue: p.quotaValue,
      quotaCount: p.quotaCount,
    })),
  );
  const coverage = redemptionCoverage({
    condominium: fund.condominium,
    horizonDays,
    stressPct: STRESS_REDEMPTION_PCT,
    queuedAmount,
    largestHolder: holder,
    curve,
  });

  const minCashPct = policy ? Number(policy.minCashPct) : 0;
  const override = policy ? num(policy.cashOverride) : null;
  const projection = projectCash({
    openingCash: override ?? curve.cashToday,
    netAssets,
    items,
    considerPlan: policy?.considerPlan ?? true,
    minCashPct,
    today,
  });
  const reasons = pressureReasons({
    coverage,
    ruptureDate: projection.ruptureDate,
    cashLimit: policy ? projection.cashLimit : null,
  });

  const className = (classId: string) =>
    fund.classes.find((c) => c.classId === classId)?.className ?? 'Classe';
  const warnings: { tipo: string; texto: string }[] = [];
  const missing = missingTerms(fund);
  if (missing.length > 0) {
    warnings.push({
      tipo: 'cadastro_incompleto',
      texto: `Falta no cadastro do fundo: ${missing.join(', ')}. A cobertura de resgate não foi avaliada.`,
    });
  }
  if (fund.condominium === 'aberto' && horizonDays !== null && dayCount === null) {
    warnings.push({
      tipo: 'contagem_de_dias',
      texto:
        'O cadastro não diz se os prazos são em dias úteis ou corridos: contados como corridos.',
    });
  }
  const stale = portfolios.filter((p) => p.date < baseDate);
  if (stale.length > 0) {
    warnings.push({
      tipo: 'classe_defasada',
      texto: `Carteira mais antiga que a de ${br(baseDate)}: ${stale.map((p) => `${className(p.classId)} (${br(p.date)})`).join(', ')}.`,
    });
  }
  if (curve.assumedCount > 0) {
    warnings.push({
      tipo: 'cota_no_prazo_padrao',
      texto: `${curve.assumedCount} cota(s) sem giro nem prazo de resgate no cadastro entraram em 30 dias. Informe o perfil de liquidez delas na aba Perfis.`,
    });
  }
  const unknown = curve.conversions.filter((c) => c.kind === 'desconhecido');
  if (unknown.length > 0) {
    warnings.push({
      tipo: 'sem_classificacao',
      texto: `${unknown.length} linha(s) sem classificação de liquidez ficaram como ilíquidas.`,
    });
  }
  if (intraFund > 0) {
    warnings.push({
      tipo: 'cota_do_proprio_fundo',
      texto: `${intraFund} cota(s) de classes do próprio fundo ficaram de fora: são passivo, não ativo.`,
    });
  }
  const assetsPct = netAssets > 0 ? (curve.totalAssets / netAssets) * 100 : 0;
  if (assetsPct > OVERSIZE_PCT) {
    warnings.push({
      tipo: 'carteira_maior_que_o_pl',
      texto: `Os ativos lidos somam ${assetsPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do PL do fundo: o arquivo pode trazer posições que não são do fundo. Os percentuais da curva são sobre os ativos.`,
    });
  }

  const inputs = {
    condominio: fund.condominium,
    prazo_cotizacao: fund.redemptionQuotaDays,
    prazo_liquidacao: fund.redemptionSettlementDays,
    contagem_de_dias: fund.termsDayCount,
    stress_pct: STRESS_REDEMPTION_PCT,
    politica: policy
      ? {
          id: policy.id,
          caixa_minimo_pct: minCashPct,
          caixa_manual: override,
          considerar_plano: policy.considerPlan,
        }
      : null,
    hoje: today,
  };
  const result = {
    carteiras: portfolios.map((p) => ({
      classe_id: p.classId,
      classe: className(p.classId),
      carteira_id: p.positionId,
      data: p.date,
      fonte: p.source,
      pl: p.netAssets,
      cota: p.quotaValue,
      linhas: p.lines.length,
    })),
    curva: {
      ativos: round(curve.totalAssets),
      pl: round(netAssets),
      caixa_de_hoje: round(curve.cashToday),
      origem_do_caixa: override === null ? 'carteira' : 'manual',
      pontos: curve.points.map((p) => ({
        dia: p.day,
        caixa: round(p.cash),
        pct_ativos: round(p.pctAssets, 4),
      })),
      degraus: curve.steps.map((s) => ({
        dias: s.days,
        valor: round(s.value),
        pct_pl: round(s.pctNetAssets, 4),
        pct_ativos: round(s.pctAssets, 4),
      })),
      iliquido: {
        valor: round(curve.illiquid.value),
        pct_ativos: round(curve.illiquid.pctAssets, 4),
        pct_pl: round(curve.illiquid.pctNetAssets, 4),
      },
      liquidez_total_em: curve.fullLiquidityDay,
      cotas_no_prazo_padrao: curve.assumedCount,
      ativos_por_prazo: curve.conversions.map((c) => ({
        chave: c.key,
        nome: c.label,
        natureza: c.kind,
        natureza_nome: LIQUIDITY_KIND_LABELS[c.kind],
        valor: round(c.value),
        regra: c.rule,
        regra_nome: CONVERSION_RULE_LABELS[c.rule],
        dia: c.day,
        iliquido: round(c.illiquid),
      })),
    },
    cobertura: {
      situacao: coverage.status,
      nota: coverage.note,
      prazo_dias: coverage.horizonDays,
      stress_pct: coverage.stressPct,
      stress_valor: round(coverage.stressAmount),
      fila_no_prazo: round(coverage.queuedAmount),
      maior_cotista: coverage.largestHolder
        ? {
            valor: round(coverage.largestHolder.amount),
            cadastro_completo: coverage.largestHolder.complete,
          }
        : null,
      definido_por: coverage.driver,
      exigido: round(coverage.required),
      liquidavel: round(coverage.available),
      razao: coverage.ratio === null ? null : round(coverage.ratio, 4),
      cobre: coverage.ok,
    },
    caixa: {
      abertura: round(projection.openingCash),
      escada: projection.rows.map((r) => ({
        id: r.id,
        data: r.date,
        rotulo: r.label,
        movimento: round(r.movement),
        saldo: round(r.balance),
        tipo: r.kind,
        vencido: r.overdue,
      })),
      meses: projection.months.map((m) => ({
        mes: m.month,
        rotulo: m.label,
        resgates: round(m.redemptions),
        entradas: round(m.inflows),
        saldo: round(m.balance),
      })),
      total_resgates: round(projection.totalRedemptions),
      total_entradas: round(projection.totalInflows),
      saldo_final: round(projection.finalBalance),
      minimo: round(projection.minimum),
      minimo_em: projection.minimumDate,
      minimo_pct_pl: round(projection.minimumPctNetAssets, 4),
      politica_pct: projection.policyPct,
      politica_valor: round(projection.policyValue),
      limite_de_caixa: policy ? round(projection.cashLimit) : null,
      ruptura_em: projection.ruptureDate,
      resgates_previstos: projection.queuedRedemptions,
      entradas_previstas: projection.queuedInflows,
      vencidos: projection.overdue,
    },
    pressao: {
      sob_pressao: reasons.length > 0,
      motivos: reasons.map((id) => ({ id, texto: PRESSURE_REASON_LABELS[id] })),
      criterio: 'proposto, a confirmar',
    },
    avisos: warnings,
  };

  return {
    baseDate,
    netAssets,
    inputs,
    result,
    underPressure: reasons.length > 0,
    missing,
  };
}

export const liquidityService = {
  /** Os fundos com a última execução e a fila de cada um. */
  async overview(now = new Date()) {
    const [funds, runs, queue] = await Promise.all([
      repository.funds(now),
      repository.lastRuns(),
      repository.listRedemptions({ status: 'previsto' }),
    ]);
    return funds.map((fund) => ({
      fund,
      run: runs.get(fund.fundId) ?? null,
      missing: missingTerms(fund),
      queued: queue.filter((r) => r.fundId === fund.fundId && r.kind === 'resgate').length,
    }));
  },

  /** Avalia todos os fundos na data (a carteira mais recente de cada classe até ela) e grava. */
  async runAll(
    date: string | null,
    by: string | null,
    options: { fundIds?: string[]; trigger?: string } = {},
    now = new Date(),
  ) {
    const today = dayInSaoPaulo(now);
    const reference = date ?? today;
    const [all, profiles, policies, redemptions] = await Promise.all([
      repository.funds(now),
      repository.profilesAt(reference),
      repository.currentPolicies(),
      repository.listRedemptions({}),
    ]);
    // Disparada por uma carteira publicada, a avaliação é só dos fundos dela.
    const funds = options.fundIds ? all.filter((f) => options.fundIds?.includes(f.fundId)) : all;
    const runs: repository.RunToSave[] = [];
    let withoutPortfolio = 0;
    for (const fund of funds) {
      const evaluated = await evaluate({
        fund,
        date: reference,
        today,
        profiles,
        policy: policies.get(fund.fundId),
        redemptions: redemptions.filter((r) => r.fundId === fund.fundId),
      });
      if (!evaluated) {
        withoutPortfolio += 1;
        continue;
      }
      runs.push({
        fundId: fund.fundId,
        date: reference,
        baseDate: evaluated.baseDate,
        netAssets: evaluated.netAssets,
        methodVersion: LIQUIDITY_METHOD_VERSION,
        inputs: { ...evaluated.inputs, disparo: options.trigger ?? 'manual' },
        result: evaluated.result,
        underPressure: evaluated.underPressure,
        pendency:
          evaluated.missing.length === 0
            ? null
            : {
                origin: QUEUE_ORIGIN,
                kind: 'prazos_de_resgate',
                title: 'Condomínio e prazos de resgate a preencher',
                description: `Falta no cadastro: ${evaluated.missing.join(', ')}. Sem isso, a Liquidez não avalia se o fundo paga os resgates. Preencha em Cadastro › Fundos e classes.`,
                areaSlug: 'backoffice',
                priority: 'MEDIUM',
                dueDate: addBusinessDays(today, DUE_BUSINESS_DAYS),
                subjectType: 'fundo',
                subjectId: fund.fundId,
                subjectLabel: fund.fundName,
                fundId: fund.fundId,
                details: { falta: evaluated.missing },
                sourceRef: { modulo: 'liquidez' },
                dedupeKey: `liquidez_prazos|${fund.fundId}`,
              },
      });
    }
    await repository.saveRuns(runs, by, now);
    return {
      date: reference,
      evaluated: runs.length,
      withoutPortfolio,
      underPressure: runs.filter((r) => r.underPressure).length,
      pendencies: runs.filter((r) => r.pendency).length,
    };
  },

  /** O fundo: a última execução gravada, a fila e a política. */
  async fund(fundId: string, now = new Date()) {
    const fund = (await repository.funds(now)).find((f) => f.fundId === fundId);
    if (!fund) throw notFound('Fundo', 'FUNDO_NAO_ENCONTRADO');
    const [run, redemptions, policies] = await Promise.all([
      repository.lastRunOf(fundId),
      repository.listRedemptions({ fundId }),
      repository.listPolicies(fundId),
    ]);
    const people = await repository.userNames([
      ...policies.map((p) => p.createdBy),
      ...redemptions.flatMap((r) => [r.createdBy, r.closedBy]),
    ]);
    const today = dayInSaoPaulo(now);
    return {
      fund,
      run,
      missing: missingTerms(fund),
      redemptions: redemptions.map((r) => ({
        ...redemptionOut(r),
        criado_por: r.createdBy ? (people.get(r.createdBy) ?? null) : null,
        fechado_por: r.closedBy ? (people.get(r.closedBy) ?? null) : null,
      })),
      upcoming: upcoming(
        redemptions.map((r) => ({
          id: r.id,
          kind: r.kind as RedemptionKind,
          clientName: r.clientName,
          settlementDate: iso(r.settlementDate),
          amount: Number(r.amount),
          status: r.status as 'previsto' | 'liquidado' | 'cancelado',
        })),
        today,
        30,
      ).map((r) => r.id),
      policies: policies.map((p) => ({
        id: p.id,
        caixa_minimo_pct: Number(p.minCashPct),
        caixa_manual: num(p.cashOverride),
        considerar_plano: p.considerPlan,
        nota: p.note,
        origem: p.source,
        vigencia_desde: iso(p.validFrom),
        vigencia_ate: p.validTo ? iso(p.validTo) : null,
        por: p.createdBy ? (people.get(p.createdBy) ?? null) : null,
      })),
    };
  },

  /** As datas sugeridas pelo regulamento para um pedido, e o valor de um resgate total. */
  async suggest(fundId: string, requestDate: string, quotas: number | null, now = new Date()) {
    const fund = (await repository.funds(now)).find((f) => f.fundId === fundId);
    if (!fund) throw notFound('Fundo', 'FUNDO_NAO_ENCONTRADO');
    const dates = suggestDates({
      requestDate,
      quotaDays: fund.redemptionQuotaDays,
      settlementDays: fund.redemptionSettlementDays,
      dayCount: dayCountOf(fund.termsDayCount),
    });
    const run = await repository.lastRunOf(fundId);
    const portfolios = ((run?.result as { carteiras?: { cota: number }[] } | null)?.carteiras ??
      []) as { cota: number }[];
    const quotaValue = portfolios.length === 1 ? portfolios[0].cota : null;
    return {
      dates,
      missing: missingTerms(fund),
      dayCount: dayCountOf(fund.termsDayCount),
      estimate: estimateFromQuotas(quotas, quotaValue),
    };
  },

  async createRedemption(
    input: {
      fundId: string;
      classId: string | null;
      personRoleId: string | null;
      kind: RedemptionKind;
      clientName: string;
      pcoCode: string | null;
      requestDate: string | null;
      quotationDate: string | null;
      settlementDate: string;
      quotaCount: number | null;
      isTotal: boolean;
      amount: number;
      note: string | null;
    },
    by: string | null,
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw notFound('Fundo', 'FUNDO_NAO_ENCONTRADO');
    }
    if (input.classId && !(await repository.classOfFund(input.classId, input.fundId))) {
      throw new AppError('A classe não é deste fundo.', 400, { code: 'CLASSE_DE_OUTRO_FUNDO' });
    }
    if (input.personRoleId) {
      const role = await repository.shareholderRole(input.personRoleId);
      if (!role || role.role !== 'cotista' || role.fundId !== input.fundId) {
        throw new AppError('O cotista escolhido não é cotista deste fundo.', 400, {
          code: 'COTISTA_DE_OUTRO_FUNDO',
        });
      }
      if (input.classId && role.classId && role.classId !== input.classId) {
        throw new AppError('O cotista escolhido é de outra classe.', 400, {
          code: 'COTISTA_DE_OUTRA_CLASSE',
        });
      }
    }
    if (input.quotationDate && input.quotationDate > input.settlementDate) {
      throw new AppError('A liquidação não pode ser antes da cotização.', 400, {
        code: 'DATAS_INVALIDAS',
      });
    }
    if (input.requestDate && input.quotationDate && input.requestDate > input.quotationDate) {
      throw new AppError('A cotização não pode ser antes do pedido.', 400, {
        code: 'DATAS_INVALIDAS',
      });
    }
    return repository.createRedemption({ ...input, by });
  },

  async closeRedemption(
    id: string,
    status: 'liquidado' | 'cancelado',
    note: string | null,
    by: string | null,
  ) {
    const row = await repository.findRedemption(id);
    if (!row) throw notFound('Resgate', 'RESGATE_NAO_ENCONTRADO');
    if (row.status !== 'previsto') {
      throw new AppError('Só o resgate previsto pode ser liquidado ou cancelado.', 409, {
        code: 'RESGATE_FECHADO',
      });
    }
    if (status === 'cancelado' && !note) {
      throw new AppError('Diga por que o resgate foi cancelado.', 400, {
        code: 'MOTIVO_OBRIGATORIO',
      });
    }
    await repository.closeRedemption(id, status, note, by, new Date());
  },

  async setPolicy(
    input: {
      fundId: string;
      minCashPct: number;
      cashOverride: number | null;
      considerPlan: boolean;
      note: string;
      validFrom: string;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw notFound('Fundo', 'FUNDO_NAO_ENCONTRADO');
    }
    return repository.setPolicy({ ...input, source: 'manual', by, now });
  },

  /**
   * Os perfis de liquidez e as cotas que podem recebê-los: as cotas das carteiras mais recentes
   * de cada fundo, com o perfil que vale (ou nenhum).
   */
  async profiles(now = new Date()) {
    const today = dayInSaoPaulo(now);
    const [rows, funds, current] = await Promise.all([
      repository.listProfiles(),
      repository.funds(now),
      repository.profilesAt(today),
    ]);
    const held = new Map<string, { value: number; funds: Set<string> }>();
    for (const fund of funds) {
      for (const c of fund.classes) {
        const p = await repository.latestPortfolio(c.classId, today);
        for (const line of p?.lines ?? []) {
          if (!line.instrumentId || line.exposure === 'participacao_intra_fundo') continue;
          if (line.block !== 'cotas') continue;
          const entry = held.get(line.instrumentId) ?? { value: 0, funds: new Set<string>() };
          entry.value += line.marketValue;
          entry.funds.add(fund.fundName);
          held.set(line.instrumentId, entry);
        }
      }
    }
    const names = await repository.instrumentInfos([
      ...rows.map((r) => r.instrumentId),
      ...held.keys(),
    ]);
    const people = await repository.userNames(rows.flatMap((r) => [r.createdBy, r.endedBy]));
    return {
      profiles: rows.map((r) => ({
        id: r.id,
        instrumento_id: r.instrumentId,
        instrumento: names.get(r.instrumentId)?.name ?? null,
        giro_diario: num(r.dailyVolume),
        prazo_de_resgate: r.redemptionDays,
        nota: r.note,
        origem: r.source,
        vigencia_desde: iso(r.validFrom),
        vigencia_ate: r.validTo ? iso(r.validTo) : null,
        criado_por: r.createdBy ? (people.get(r.createdBy) ?? null) : null,
        encerrado_por: r.endedBy ? (people.get(r.endedBy) ?? null) : null,
      })),
      candidates: [...held.entries()]
        .map(([id, h]) => ({
          instrumento_id: id,
          instrumento: names.get(id)?.name ?? id,
          valor_nas_carteiras: round(h.value),
          fundos: [...h.funds].sort(),
          tem_perfil: current.has(id),
        }))
        .sort((a, b) => b.valor_nas_carteiras - a.valor_nas_carteiras),
    };
  },

  async createProfile(
    input: {
      instrumentId: string;
      dailyVolume: number | null;
      redemptionDays: number | null;
      note: string;
      validFrom: string;
    },
    by: string | null,
    now = new Date(),
  ) {
    if (input.dailyVolume === null && input.redemptionDays === null) {
      throw new AppError('Informe o giro diário, o prazo de resgate ou os dois.', 400, {
        code: 'PERFIL_VAZIO',
      });
    }
    if (!(await repository.instrumentExists(input.instrumentId))) {
      throw notFound('Instrumento', 'INSTRUMENTO_NAO_ENCONTRADO');
    }
    return repository.createProfile({ ...input, source: 'manual', by, now });
  },

  async endProfile(id: string, until: string, by: string | null, now = new Date()) {
    const row = await repository.findProfile(id);
    if (!row) throw notFound('Perfil de liquidez', 'PERFIL_NAO_ENCONTRADO');
    if (row.validTo) {
      throw new AppError('O perfil já está encerrado.', 409, { code: 'PERFIL_ENCERRADO' });
    }
    if (until < iso(row.validFrom)) {
      throw new AppError('O fim da vigência não pode ser anterior ao início.', 400, {
        code: 'VIGENCIA_INVALIDA',
      });
    }
    await repository.endProfile(id, until, by, now);
  },
};
