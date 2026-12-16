import type { RequestHandler } from 'express';

import {
  RULE_KIND_LABELS,
  RULE_KINDS,
  RULE_SOURCE_LABELS,
  RULE_SOURCES,
  RULE_TOLERANCE_PP,
  type RuleKind,
  type RuleSource,
} from '@shared/domain/complianceRules';
import type { ManagerScope } from '@shared/domain/managerScope';
import { metric } from '@shared/domain/metrics';
import { SEGMENT_LABELS, SEGMENTS } from '@shared/domain/segments';

import type {
  EndRuleBody,
  ExceptionBody,
  ListBreachesQuery,
  ListRulesQuery,
  RuleBody,
  RunBody,
  SettingBody,
} from '../schemas/complianceSchemas';
import { complianceService, type Scope } from '../services/complianceService';
import {
  BASES,
  BASIS_LABELS,
  BREACH_STATUS_LABELS,
  COMPLIANCE_METHOD_VERSION,
  PROFILE_LABELS,
  PROFILES,
  profileOfType,
  type BreachStatus,
  type Profile,
} from '../utils/policy';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/** Sem o middleware `attachManagerScope`, o escopo é vazio: não enxerga gestora nenhuma. */
const scopeOf = (req: Parameters<RequestHandler>[0]): ManagerScope =>
  req.managerScope ?? { userId: req.auth?.userId ?? '', all: false, managerCnpjs: [] };

type BreachRow = Awaited<ReturnType<typeof complianceService.breaches>>['rows'][number];

const breachOut = (b: BreachRow, scope: Scope | null | undefined, pendingId: string | null) => ({
  id: b.id,
  base_id: b.scopeKey,
  fundo_id: b.fundId,
  fundo: scope?.fundName ?? null,
  classe_id: b.classId,
  classe: scope?.className ?? null,
  regra_id: b.ruleKey,
  regra: b.ruleName,
  tipo: b.kind,
  tipo_nome: RULE_KIND_LABELS[b.kind as RuleKind] ?? b.kind,
  alvo: b.target,
  severidade: b.severity,
  fonte: b.source,
  fonte_nome: RULE_SOURCE_LABELS[b.source as RuleSource] ?? b.source,
  limite: Number(b.limitPct),
  direcao: b.direction,
  valor: Number(b.actual),
  desde: day(b.firstDate),
  ate: day(b.lastDate),
  situacao: b.status,
  situacao_nome: BREACH_STATUS_LABELS[b.status as BreachStatus] ?? b.status,
  excecao_ate: day(b.exceptionUntil),
  excecao_motivo: b.exceptionNote,
  pedido_de_excecao_id: pendingId,
  aberto_em: b.openedAt.toISOString(),
  fechado_em: b.closedAt?.toISOString() ?? null,
});

/** As bases, com a última execução e os rompimentos de cada uma, e os catálogos da tela. */
export const getOverview: RequestHandler = async (req, res, next) => {
  try {
    const rows = await complianceService.overview(scopeOf(req));
    res.json({
      enquadramento: {
        versao: COMPLIANCE_METHOD_VERSION,
        tolerancia_pp: RULE_TOLERANCE_PP,
        perfis: PROFILES.map((id) => ({ id, nome: PROFILE_LABELS[id] })),
        bases: BASES.map((id) => ({ id, nome: BASIS_LABELS[id] })),
        tipos_de_regra: RULE_KINDS.map((id) => ({ id, nome: RULE_KIND_LABELS[id] })),
        fontes: RULE_SOURCES.map((id) => ({ id, nome: RULE_SOURCE_LABELS[id] })),
        segmentos: SEGMENTS.map((id) => ({ id, nome: SEGMENT_LABELS[id] })),
        metricas: ['regras_fora_do_limite', 'concentracao_por_emissor'].map((id) => {
          const m = metric(id);
          return { id: m.id, nome: m.name, definicao: m.definition, selo: m.seal };
        }),
        linhas: rows.map(({ scope, run, open, excepted, oldestOpen }) => ({
          base_id: scope.scopeKey,
          fundo_id: scope.fundId,
          fundo: scope.fundName,
          classe_id: scope.classId,
          classe: scope.className,
          base: scope.basis,
          perfil: scope.profile,
          perfil_nome: PROFILE_LABELS[scope.profile],
          perfil_sugerido: scope.profileSuggested,
          ultima_execucao: run
            ? {
                id: run.id,
                data: day(run.date),
                data_da_carteira: day(run.baseDate),
                em: run.runAt.toISOString(),
                pl: Number(run.netAssets),
                rompidas: run.breachCount,
                bloqueantes: run.blockingCount,
                resultado: run.result,
              }
            : null,
          abertos: open,
          com_excecao: excepted,
          fora_desde: oldestOpen,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postRun: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RunBody;
    const r = await complianceService.runAll(b.data ?? null, actor(req), {
      ...(b.fundo_id ? { fundIds: [b.fundo_id] } : {}),
      scope: scopeOf(req),
    });
    res.status(201).json({
      data: r.date,
      avaliadas: r.evaluated,
      sem_carteira: r.withoutPortfolio,
      novos: r.opened,
      mantidos: r.kept,
      resolvidos: r.resolved,
    });
  } catch (error) {
    next(error);
  }
};

export const listBreaches: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListBreachesQuery;
    const r = await complianceService.breaches(
      { status: q.situacao, fundId: q.fundo_id },
      scopeOf(req),
    );
    res.json({
      rompimentos: r.rows.map((b) =>
        breachOut(b, r.scopes.get(b.scopeKey), r.pending.get(`rompimento:${b.id}`) ?? null),
      ),
    });
  } catch (error) {
    next(error);
  }
};

export const getBreach: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const d = await complianceService.detail(req.params.id, scopeOf(req));
    res.json({
      rompimento: {
        ...breachOut(d.row, d.scope, d.pendingRequestId),
        detalhes: d.row.details,
        excecao_pedida_por: d.row.exceptionBy ? (d.people.get(d.row.exceptionBy) ?? null) : null,
        fechado_por: d.row.closedBy ? (d.people.get(d.row.closedBy) ?? null) : null,
        nota_do_fechamento: d.row.closeNote,
        historico: d.row.events.map((e) => ({
          tipo: e.kind,
          nota: e.note,
          dados: e.data,
          por: e.actorId ? (d.people.get(e.actorId) ?? null) : null,
          em: e.at.toISOString(),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const postException: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as ExceptionBody;
    const r = await complianceService.requestException(
      req.params.id,
      b.motivo,
      b.valida_ate,
      actor(req),
      scopeOf(req),
    );
    res.status(202).json({ pedido_id: r.requestId });
  } catch (error) {
    next(error);
  }
};

export const listRules: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ListRulesQuery;
    const r = await complianceService.rules(q.fundo_id, scopeOf(req));
    const fundName = new Map(r.funds.map((f) => [f.fundId, f.fundName]));
    const className = new Map(
      r.funds.flatMap((f) => f.classes.map((c) => [c.classId, c.className] as const)),
    );
    res.json({
      regras: r.rows.map((rule) => ({
        id: rule.id,
        fundo_id: rule.fundId,
        fundo: fundName.get(rule.fundId) ?? null,
        classe_id: rule.classId,
        classe: rule.classId ? (className.get(rule.classId) ?? null) : null,
        nome: rule.name,
        tipo: rule.kind,
        tipo_nome: RULE_KIND_LABELS[rule.kind as RuleKind] ?? rule.kind,
        alvo: rule.target,
        limite: Number(rule.limitPct),
        direcao: rule.direction,
        severidade: rule.severity,
        fonte: rule.source,
        fonte_nome: RULE_SOURCE_LABELS[rule.source as RuleSource] ?? rule.source,
        clausula: rule.clause,
        observacao: rule.note,
        vigencia_desde: day(rule.validFrom),
        vigencia_ate: day(rule.validTo),
        criada_por: rule.createdBy ? (r.people.get(rule.createdBy) ?? null) : null,
        encerrada_por: rule.endedBy ? (r.people.get(rule.endedBy) ?? null) : null,
      })),
      fundos: r.funds
        .filter((f) => f.classes.length > 0)
        .map((f) => ({
          id: f.fundId,
          nome: f.fundName,
          classes: f.classes.map((c) => ({ id: c.classId, nome: c.className })),
        })),
    });
  } catch (error) {
    next(error);
  }
};

export const postRule: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as RuleBody;
    const id = await complianceService.createRule(
      {
        fundId: b.fundo_id,
        classId: b.classe_id,
        name: b.nome,
        kind: b.tipo,
        target: b.alvo,
        limitPct: b.limite,
        severity: b.severidade,
        source: b.fonte,
        clause: b.clausula,
        note: b.observacao,
        validFrom: b.vigencia_desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};

export const postEndRule: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const b = req.body as EndRuleBody;
    await complianceService.endRule(req.params.id, b.ate, actor(req), scopeOf(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const listSettings: RequestHandler = async (req, res, next) => {
  try {
    const rows = await complianceService.settings(scopeOf(req));
    res.json({
      configuracoes: rows.map(({ fund, setting, people }) => {
        const suggested = profileOfType(fund.typeCode);
        return {
          fundo_id: fund.fundId,
          fundo: fund.fundName,
          classes: fund.classes.length,
          tipo_anbima: fund.typeCode,
          configurado: Boolean(setting),
          base: setting?.basis ?? 'classe',
          perfil: (setting?.profile ?? suggested) as Profile,
          perfil_sugerido: suggested,
          nota: setting?.note ?? null,
          vigencia_desde: setting ? day(setting.validFrom) : null,
          por: setting?.createdBy ? (people.get(setting.createdBy) ?? null) : null,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};

export const postSetting: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as SettingBody;
    const id = await complianceService.setSetting(
      {
        fundId: b.fundo_id,
        basis: b.base,
        profile: b.perfil,
        note: b.nota,
        validFrom: b.vigencia_desde,
      },
      actor(req),
    );
    res.status(201).json({ id });
  } catch (error) {
    next(error);
  }
};
