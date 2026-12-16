import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import { filterByFund, restrictFundIds, type ManagerScope } from '@shared/domain/managerScope';
import { onlyDigits } from '@shared/utils/onlyDigits';
import {
  effectiveRules,
  RULE_SOURCE_LABELS,
  ruleTemplates,
  type RuleKind,
  type RuleSeverity,
  type RuleSource,
} from '@shared/domain/complianceRules';
import { SEGMENTS } from '@shared/domain/segments';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/complianceRepository';
import {
  assess,
  planBreaches,
  type AssessedCheck,
  type AssessmentWarning,
  type RuleWithClause,
} from '../utils/assessment';
import {
  COMPLIANCE_METHOD_VERSION,
  DUE_BUSINESS_DAYS,
  profileOfType,
  type Basis,
  type Profile,
} from '../utils/policy';
import { buildPositions } from '@shared/domain/portfolioPositions';

/**
 * Gestão › Controle › Enquadramento (pacote controle; decisões do usuário de 13/11/2026). Um
 * motor de regras só, o do pré-trade; a execução é gravada; a regra fora do limite vira
 * rompimento com "desde quando" e pendência na fila de risco e compliance; a exceção pede a
 * aprovação de outra pessoa e tem validade.
 */

export const BREACH_EXCEPTION = 'excecao_de_enquadramento';
const exceptionKey = (breachId: string) => `rompimento:${breachId}`;

const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrado.`, 404, { code });
const br = (iso: string) => iso.split('-').reverse().join('/');
const pctText = (value: number | null) =>
  value === null
    ? '—'
    : `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const iso = (date: Date) => date.toISOString().slice(0, 10);

export interface Scope {
  scopeKey: string;
  fundId: string;
  fundName: string;
  classId: string | null;
  className: string | null;
  basis: Basis;
  profile: Profile;
  /** Ninguém configurou o fundo: o perfil veio do tipo ANBIMA da ficha. */
  profileSuggested: boolean;
  classes: { classId: string; className: string }[];
}

type StoredRule = Awaited<ReturnType<typeof repository.rulesAt>>[number];

const toRule = (r: StoredRule): RuleWithClause => ({
  id: r.id,
  name: r.name,
  kind: r.kind as RuleKind,
  target: r.target,
  limitPct: Number(r.limitPct),
  direction: r.direction as 'max' | 'min',
  severity: r.severity as RuleSeverity,
  source: r.source as RuleSource,
  active: true,
  clause: r.clause,
});

/** O resultado de uma regra, como é gravado na execução e devolvido à tela. */
const checkOut = (c: AssessedCheck) => ({
  regra_id: c.ruleKey,
  nome: c.name,
  tipo: c.kind,
  alvo: c.target,
  limite: c.limitPct,
  direcao: c.direction,
  severidade: c.severity,
  fonte: c.source,
  fonte_nome: RULE_SOURCE_LABELS[c.source],
  clausula: c.clause,
  modelo: c.template,
  valor: c.actual,
  situacao: c.status,
  composicao: c.contributors.map((x) => ({ nome: x.label, valor: x.value, pct: x.pct })),
  mede_securitizadora: c.measuresSecuritizer,
});

const warningOut = (w: {
  kind: string;
  text: string;
  count: number | null;
  value: number | null;
}) => ({
  tipo: w.kind,
  texto: w.text,
  quantidade: w.count,
  valor: w.value,
});

async function scopes(now: Date): Promise<Scope[]> {
  const [funds, settings] = await Promise.all([
    repository.funds(now),
    repository.currentSettings(),
  ]);
  const list: Scope[] = [];
  for (const fund of funds) {
    if (fund.classes.length === 0) continue;
    const setting = settings.get(fund.fundId);
    const basis = (setting?.basis ?? 'classe') as Basis;
    const base = {
      fundId: fund.fundId,
      fundName: fund.fundName,
      basis,
      profile: (setting?.profile ?? profileOfType(fund.typeCode)) as Profile,
      profileSuggested: !setting,
    };
    if (basis === 'fundo') {
      list.push({
        ...base,
        scopeKey: `fundo:${fund.fundId}`,
        classId: null,
        className: null,
        classes: fund.classes,
      });
      continue;
    }
    for (const c of fund.classes) {
      list.push({
        ...base,
        scopeKey: `classe:${c.classId}`,
        classId: c.classId,
        className: c.className,
        classes: [c],
      });
    }
  }
  return list;
}

/** Avalia uma base numa data. Nulo quando nenhuma subclasse da base tem carteira até a data. */
async function evaluate(scope: Scope, date: string, registered: StoredRule[]) {
  const loaded = await Promise.all(
    scope.classes.map((c) => repository.latestPortfolio(c.classId, date)),
  );
  const portfolios = loaded.filter((p): p is NonNullable<typeof p> => p !== null);
  if (portfolios.length === 0) return null;
  const baseDate = portfolios.map((p) => p.date).sort()[portfolios.length - 1];
  const netAssets = portfolios.reduce((s, p) => s + p.netAssets, 0);
  const lines = portfolios.flatMap((p) => p.lines);
  const instruments = await repository.instrumentInfos(lines.map((l) => l.instrumentId));
  const issuers = await repository.issuerNames([
    ...lines.map((l) => l.issuerCnpj),
    ...[...instruments.values()].map((i) => i.issuerCnpj),
  ]);
  const built = buildPositions(lines, instruments, issuers, {
    skipIntraFund: scope.basis === 'fundo',
  });
  const rules = effectiveRules(
    ruleTemplates(scope.profile).map((t) => ({ ...t, clause: null })),
    registered
      .filter(
        (r) => r.fundId === scope.fundId && (r.classId === null || r.classId === scope.classId),
      )
      .map(toRule),
  ) as RuleWithClause[];
  const assessment = assess({ rules, positions: built.positions, netAssets });

  const className = (classId: string) =>
    scope.classes.find((c) => c.classId === classId)?.className ?? 'Subclasse';
  const warnings: { kind: string; text: string; count: number | null; value: number | null }[] = [
    ...assessment.warnings.map((w: AssessmentWarning) => ({ ...w })),
  ];
  const stale = portfolios.filter((p) => p.date < baseDate);
  if (stale.length > 0) {
    warnings.push({
      kind: 'classe_defasada',
      text: `Carteira mais antiga que a de ${br(baseDate)}: ${stale.map((p) => `${className(p.classId)} (${br(p.date)})`).join(', ')}.`,
      count: stale.length,
      value: null,
    });
  }
  const missing = scope.classes.filter((c) => !portfolios.some((p) => p.classId === c.classId));
  if (missing.length > 0) {
    warnings.push({
      kind: 'classe_sem_carteira',
      text: `Sem carteira até ${br(date)}: ${missing.map((c) => c.className).join(', ')}.`,
      count: missing.length,
      value: null,
    });
  }
  if (built.unknownBlocks.length > 0) {
    warnings.push({
      kind: 'bloco_desconhecido',
      text: `Linhas de um bloco do arquivo que não está na tabela de segmentos ficaram de fora: ${built.unknownBlocks.join(', ')}.`,
      count: built.unknownBlocks.length,
      value: null,
    });
  }
  if (built.intraFund.count > 0) {
    warnings.push({
      kind: 'cota_do_proprio_fundo',
      text: `${built.intraFund.count} cota(s) de subclasses do próprio fundo ficaram de fora: na base "fundo inteiro" elas são o passivo, não um ativo.`,
      count: built.intraFund.count,
      value: Math.round(built.intraFund.value * 100) / 100,
    });
  }
  return { portfolios, baseDate, netAssets, rules, assessment, warnings, className };
}

const subjectLabel = (scope: Pick<Scope, 'fundName' | 'className'>) =>
  scope.className ? `${scope.fundName} › ${scope.className}` : `${scope.fundName} (fundo inteiro)`;

export const complianceService = {
  /**
   * As bases (subclasse ou fundo) dos fundos do escopo da pessoa, com a última execução e os
   * rompimentos de cada uma.
   */
  async overview(scope: ManagerScope, now = new Date()) {
    const allowed = await fundIdsInScope(scope);
    const [all, runs, breaches] = await Promise.all([
      scopes(now),
      repository.lastRuns(),
      repository.listBreaches(allowed ? { fundIds: [...allowed] } : {}),
    ]);
    const list = filterByFund(all, allowed, (s) => s.fundId);
    return list.map((base) => {
      const mine = breaches.filter((b) => b.scopeKey === base.scopeKey);
      return {
        scope: base,
        run: runs.get(base.scopeKey) ?? null,
        open: mine.filter((b) => b.status === 'aberto').length,
        excepted: mine.filter((b) => b.status === 'excecao').length,
        oldestOpen:
          mine
            .filter((b) => b.status !== 'resolvido')
            .map((b) => iso(b.firstDate))
            .sort()[0] ?? null,
      };
    });
  },

  /**
   * Avalia todas as bases na data (a carteira mais recente de cada uma até ela) e grava. Com
   * `scope` (a avaliação pedida por uma pessoa), só dos fundos da gestora dela.
   */
  async runAll(
    date: string | null,
    by: string | null,
    options: { fundIds?: string[]; trigger?: string; scope?: ManagerScope } = {},
    now = new Date(),
  ) {
    const today = dayInSaoPaulo(now);
    const reference = date ?? today;
    const fundIds = restrictFundIds(
      options.fundIds,
      options.scope ? await fundIdsInScope(options.scope) : null,
    );
    const [all, registered] = await Promise.all([scopes(now), repository.rulesAt(reference)]);
    // Disparada por uma carteira publicada, a avaliação é só dos fundos dela.
    const list = fundIds ? all.filter((s) => fundIds.includes(s.fundId)) : all;
    const trigger = options.trigger ?? 'manual';
    const totals = { evaluated: 0, withoutPortfolio: 0, opened: 0, kept: 0, resolved: 0 };
    for (const scope of list) {
      const evaluated = await evaluate(scope, reference, registered);
      if (!evaluated) {
        totals.withoutPortfolio += 1;
        continue;
      }
      const known = await repository.knownBreaches(scope.scopeKey);
      const plan = planBreaches(
        known.map((b) => ({
          id: b.id,
          ruleKey: b.ruleKey,
          status: b.status,
          lastDate: iso(b.lastDate),
          exceptionUntil: b.exceptionUntil ? iso(b.exceptionUntil) : null,
        })),
        evaluated.assessment.checks,
        { baseDate: evaluated.baseDate, today },
      );
      await repository.applyRun({
        fundId: scope.fundId,
        classId: scope.classId,
        scopeKey: scope.scopeKey,
        basis: scope.basis,
        profile: scope.profile,
        date: reference,
        baseDate: evaluated.baseDate,
        netAssets: evaluated.netAssets,
        methodVersion: COMPLIANCE_METHOD_VERSION,
        rules: evaluated.rules,
        result: {
          perfil_sugerido: scope.profileSuggested,
          disparo: trigger,
          carteiras: evaluated.portfolios.map((p) => ({
            classe_id: p.classId,
            classe: evaluated.className(p.classId),
            carteira_id: p.positionId,
            data: p.date,
            fonte: p.source,
            pl: p.netAssets,
            linhas: p.lines.length,
          })),
          regras: evaluated.assessment.checks.map(checkOut),
          avisos: evaluated.warnings.map(warningOut),
        },
        breachCount: evaluated.assessment.breaches,
        blockingCount: evaluated.assessment.blocking,
        plan,
        subjectLabel: subjectLabel(scope),
        dueDates: {
          bloqueante: addBusinessDays(today, DUE_BUSINESS_DAYS.bloqueante),
          alerta: addBusinessDays(today, DUE_BUSINESS_DAYS.alerta),
        },
        by,
        now,
      });
      totals.evaluated += 1;
      totals.opened += plan.open.length;
      totals.kept += plan.keep.length;
      totals.resolved += plan.resolve.length;
    }
    // Só a avaliação de todos os fundos sabe quais bases deixaram de existir.
    if (!fundIds) {
      totals.resolved += await repository.closeOrphanBreaches(
        list.map((s) => s.scopeKey),
        by,
        now,
      );
    }
    return { date: reference, ...totals };
  },

  /** Os rompimentos dos fundos do escopo da pessoa. */
  async breaches(
    filter: { status?: string; fundId?: string },
    scope: ManagerScope,
    now = new Date(),
  ) {
    const allowed = await fundIdsInScope(scope);
    const [rows, list, pending] = await Promise.all([
      repository.listBreaches(allowed ? { ...filter, fundIds: [...allowed] } : filter),
      scopes(now),
      pendingApprovalKeys(BREACH_EXCEPTION),
    ]);
    return { rows, scopes: new Map(list.map((s) => [s.scopeKey, s])), pending };
  },

  /** O rompimento é de um fundo: fora do escopo da pessoa, 403 (`FORA_DA_GESTORA`). */
  async detail(id: string, scope: ManagerScope, now = new Date()) {
    const row = await repository.findBreach(id);
    if (!row) throw notFound('Rompimento', 'ROMPIMENTO_NAO_ENCONTRADO');
    await assertFundsInScope(scope, [row.fundId]);
    const [list, people, pending] = await Promise.all([
      scopes(now),
      repository.userNames([row.closedBy, row.exceptionBy, ...row.events.map((e) => e.actorId)]),
      pendingApprovalKeys(BREACH_EXCEPTION),
    ]);
    return {
      row,
      scope: list.find((s) => s.scopeKey === row.scopeKey) ?? null,
      people,
      pendingRequestId: pending.get(exceptionKey(id)) ?? null,
    };
  },

  /** Pede a exceção: a regra continua fora do limite, com motivo e validade, e outra pessoa aprova. */
  async requestException(
    id: string,
    note: string,
    until: string,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const row = await repository.findBreach(id);
    if (!row) throw notFound('Rompimento', 'ROMPIMENTO_NAO_ENCONTRADO');
    await assertFundsInScope(scope, [row.fundId]);
    if (row.status !== 'aberto') {
      throw new AppError('Só o rompimento aberto recebe exceção.', 409, {
        code: 'ROMPIMENTO_NAO_ABERTO',
      });
    }
    if (until <= dayInSaoPaulo(now)) {
      throw new AppError('A validade da exceção tem de ser uma data futura.', 400, {
        code: 'VALIDADE_INVALIDA',
      });
    }
    const breachScope = (await scopes(now)).find((s) => s.scopeKey === row.scopeKey);
    const label = breachScope ? subjectLabel(breachScope) : 'Fundo';
    const limit = `${row.direction === 'max' ? 'no máximo' : 'no mínimo'} ${pctText(Number(row.limitPct))}`;
    const requestId = await openApprovalRequest({
      kind: BREACH_EXCEPTION,
      subjectType: 'rompimento',
      subjectId: id,
      subjectLabel: `${label}: ${row.ruleName}`,
      fundId: row.fundId,
      payload: { breach_id: id, until, fund_id: row.fundId },
      before: {
        itens: [
          { rotulo: 'Regra', valor: row.ruleName },
          { rotulo: 'Fonte', valor: RULE_SOURCE_LABELS[row.source as RuleSource] ?? row.source },
          { rotulo: 'Limite', valor: limit },
          { rotulo: 'Está em', valor: pctText(Number(row.actual)) },
          { rotulo: 'Fora desde', valor: br(iso(row.firstDate)) },
          { rotulo: 'Severidade', valor: row.severity },
        ],
      },
      after: {
        efeito: `A regra continua medida e mostrada como fora do limite, com a exceção, até ${br(until)}. A pendência sai da fila; se a exceção vencer e a regra continuar fora, a pendência volta.`,
      },
      reason: note,
      requestedBy: by,
      openKey: exceptionKey(id),
    });
    await repository.addEvent(
      id,
      'pedido_de_excecao',
      note,
      { valida_ate: until, pedido_id: requestId },
      by,
      now,
    );
    return { requestId };
  },

  /* ------------------------------ regras e configuração ------------------------------ */

  /** As regras (sempre de um fundo) e os fundos do escopo da pessoa. */
  async rules(fundId: string | undefined, scope: ManagerScope, now = new Date()) {
    const [listed, all, allowed] = await Promise.all([
      repository.listRules(fundId),
      repository.funds(now),
      fundIdsInScope(scope),
    ]);
    const rows = filterByFund(listed, allowed, (r) => r.fundId);
    const funds = filterByFund(all, allowed, (f) => f.fundId);
    const people = await repository.userNames(rows.flatMap((r) => [r.createdBy, r.endedBy]));
    return { rows, funds, people };
  },

  async createRule(
    input: {
      fundId: string;
      classId: string | null;
      name: string;
      kind: RuleKind;
      target: string | null;
      limitPct: number;
      severity: RuleSeverity;
      source: RuleSource;
      clause: string;
      note: string | null;
      validFrom: string;
    },
    by: string | null,
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    if (input.classId && !(await repository.classOfFund(input.classId, input.fundId))) {
      throw new AppError('A subclasse não é deste fundo.', 400, { code: 'CLASSE_DE_OUTRO_FUNDO' });
    }
    const target = normalizeTarget(input.kind, input.target);
    return repository.createRule({
      ...input,
      target,
      direction: input.kind === 'segment_min' ? 'min' : 'max',
      by,
    });
  },

  /** A regra é de um fundo: fora do escopo da pessoa, 403 (`FORA_DA_GESTORA`). */
  async endRule(
    id: string,
    until: string,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    const row = await repository.findRule(id);
    if (!row) throw new AppError('Regra não encontrada.', 404, { code: 'REGRA_NAO_ENCONTRADA' });
    await assertFundsInScope(scope, [row.fundId]);
    if (row.validTo) {
      throw new AppError('A regra já está encerrada.', 409, { code: 'REGRA_ENCERRADA' });
    }
    if (until < iso(row.validFrom)) {
      throw new AppError('O fim da vigência não pode ser anterior ao início.', 400, {
        code: 'VIGENCIA_INVALIDA',
      });
    }
    await repository.endRule(id, until, by, now);
  },

  /** A configuração de cada fundo do escopo da pessoa. */
  async settings(scope: ManagerScope, now = new Date()) {
    const [all, settings, allowed] = await Promise.all([
      repository.funds(now),
      repository.currentSettings(),
      fundIdsInScope(scope),
    ]);
    const funds = filterByFund(all, allowed, (f) => f.fundId);
    const people = await repository.userNames([...settings.values()].map((s) => s.createdBy));
    return funds
      .filter((f) => f.classes.length > 0)
      .map((f) => ({ fund: f, setting: settings.get(f.fundId) ?? null, people }));
  },

  async setSetting(
    input: { fundId: string; basis: Basis; profile: Profile; note: string; validFrom: string },
    by: string | null,
    now = new Date(),
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    return repository.setSetting({ ...input, by, now });
  },
};

/** O alvo que cada tipo de regra aceita; o que não serve é recusado, não adivinhado. */
function normalizeTarget(kind: RuleKind, target: string | null): string | null {
  const invalid = (message: string) => new AppError(message, 400, { code: 'ALVO_INVALIDO' });
  switch (kind) {
    case 'segment_min':
    case 'segment_max':
      if (!target || !(SEGMENTS as readonly string[]).includes(target)) {
        throw invalid('Escolha o segmento da regra.');
      }
      return target;
    case 'issuer_max': {
      if (!target) return null;
      const cnpj = onlyDigits(target);
      if (cnpj.length !== 14)
        throw invalid(
          'Informe o CNPJ do emissor com 14 dígitos, ou deixe vazio para valer para qualquer emissor.',
        );
      return cnpj;
    }
    case 'indexador_max':
      return target?.trim() || null;
    case 'asset_max':
      return null;
    case 'top_issuers_max': {
      const n = Number(target ?? 5);
      if (!Number.isInteger(n) || n < 2 || n > 20) {
        throw invalid('Diga quantos emissores entram na soma (de 2 a 20).');
      }
      return String(n);
    }
  }
}

/** O executor do pedido de exceção, registrado no `app.ts`. */
export const breachExceptionExecutor: ApprovalExecutor = {
  kind: BREACH_EXCEPTION,
  label: 'Exceção de enquadramento',
  capability: 'gerir_enquadramento',
  // O enquadramento mora na aba Risco do fundo; pedido antigo, sem o fundo no conteúdo, abre a lista.
  whereToSee: (request) => {
    const fundId = (request.payload as { fund_id?: string } | null)?.fund_id;
    return fundId
      ? `/operacao/fundos/${fundId}/risco/enquadramento?rompimento=${request.subjectId}`
      : '/operacao/fundos';
  },
  async execute(request) {
    const payload = request.payload as { breach_id: string; until: string };
    const row = await repository.findBreach(payload.breach_id);
    if (!row) throw notFound('Rompimento', 'ROMPIMENTO_NAO_ENCONTRADO');
    // Confere de novo: o rompimento pode ter sido resolvido desde o pedido.
    if (row.status !== 'aberto') {
      throw new AppError('O rompimento não está mais aberto.', 409, {
        code: 'ROMPIMENTO_NAO_ABERTO',
      });
    }
    const now = new Date();
    if (payload.until <= dayInSaoPaulo(now)) {
      throw new AppError('A validade pedida já passou.', 409, { code: 'VALIDADE_INVALIDA' });
    }
    await repository.grantException({
      id: row.id,
      until: payload.until,
      note: request.reason,
      requestedBy: request.requestedBy,
      approvedBy: request.approvedBy,
      now,
    });
    return { rompimento_id: row.id, valida_ate: payload.until, valor: Number(row.actual) };
  },
};
