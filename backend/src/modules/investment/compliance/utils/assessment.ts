import {
  isTemplate,
  ruleActual,
  ruleExposures,
  topCount,
  withinLimit,
  type ComplianceRule,
  type ExposureGroup,
} from '@shared/domain/complianceRules';

import { OVERSIZE_PCT } from './policy';
import type { CompliancePosition } from '@shared/domain/portfolioPositions';

/**
 * A avaliação de uma base (subclasse ou fundo) num dia: o motor de regras de `shared/`, mais o que
 * a tela precisa para explicar o número — quem compõe a exposição, o que ficou fora da regra e
 * por quê. Puro.
 */

export type CheckStatus = 'ok' | 'rompida' | 'nao_se_aplica';

export interface RuleWithClause extends ComplianceRule {
  /** O artigo ou a cláusula; nulo na regra-modelo, cuja origem não foi conferida. */
  clause: string | null;
}

export interface Contributor {
  label: string;
  value: number;
  pct: number;
}

export interface AssessedCheck {
  ruleKey: string;
  name: string;
  kind: ComplianceRule['kind'];
  target: string | null;
  limitPct: number;
  direction: 'max' | 'min';
  severity: ComplianceRule['severity'];
  source: ComplianceRule['source'];
  clause: string | null;
  /** Regra-modelo: ponto de partida, com a origem a confirmar. */
  template: boolean;
  /** Em % do PL; nulo quando a regra não se aplica. */
  actual: number | null;
  status: CheckStatus;
  /** Quem compõe o número, do maior para o menor. */
  contributors: Contributor[];
  /** O emissor medido é uma securitizadora (CRI e CRA), não o devedor. */
  measuresSecuritizer: boolean;
}

export interface AssessmentWarning {
  kind: 'sem_pl' | 'sem_emissor' | 'carteira_maior_que_a_base';
  text: string;
  count: number | null;
  value: number | null;
}

export interface Assessment {
  checks: AssessedCheck[];
  warnings: AssessmentWarning[];
  breaches: number;
  blocking: number;
}

const pct = (value: number, base: number): number => (base ? (value / base) * 100 : 0);
const round = (value: number, digits = 4): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};
const brl = (value: number): string =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Os grupos que entram no número da regra (e não todos os que ela olhou). */
function leading(rule: ComplianceRule, groups: ExposureGroup[]): ExposureGroup[] {
  switch (rule.kind) {
    case 'segment_min':
    case 'segment_max':
      return groups.slice(0, 5);
    case 'issuer_max':
    case 'indexador_max':
      return rule.target ? groups.filter((g) => g.key === rule.target) : groups.slice(0, 5);
    case 'asset_max':
      return groups.slice(0, 5);
    case 'top_issuers_max':
      return groups.slice(0, topCount(rule));
  }
}

export function assess(input: {
  rules: RuleWithClause[];
  positions: CompliancePosition[];
  netAssets: number;
}): Assessment {
  const { positions, netAssets } = input;
  const rules = input.rules.filter((r) => r.active);
  const applies = netAssets > 0;
  const securitizers = new Set(
    positions.filter((p) => p.securitized && p.issuer).map((p) => p.issuer as string),
  );

  const checks = rules.map((rule): AssessedCheck => {
    const base = {
      ruleKey: rule.id,
      name: rule.name,
      kind: rule.kind,
      target: rule.target,
      limitPct: rule.limitPct,
      direction: rule.direction,
      severity: rule.severity,
      source: rule.source,
      clause: rule.clause,
      template: isTemplate(rule),
    };
    // Com PL zero, o percentual não existe: a regra não se aplica, em vez de passar com 0%.
    if (!applies) {
      return {
        ...base,
        actual: null,
        status: 'nao_se_aplica',
        contributors: [],
        measuresSecuritizer: false,
      };
    }
    const actual = ruleActual(rule, positions, netAssets);
    const groups = leading(rule, ruleExposures(rule, positions));
    const byIssuer = rule.kind === 'issuer_max' || rule.kind === 'top_issuers_max';
    return {
      ...base,
      actual: round(actual),
      status: withinLimit(rule, actual) ? 'ok' : 'rompida',
      contributors: groups.map((g) => ({
        label: g.label,
        value: round(g.value, 2),
        pct: round(pct(g.value, netAssets)),
      })),
      measuresSecuritizer: byIssuer && groups.slice(0, 1).some((g) => securitizers.has(g.key)),
    };
  });

  const warnings: AssessmentWarning[] = [];
  if (!applies) {
    warnings.push({
      kind: 'sem_pl',
      text: 'O PL da base é zero: nenhuma regra se aplica.',
      count: null,
      value: null,
    });
  } else {
    const missing = positions.filter((p) => p.missingIssuer);
    if (missing.length > 0) {
      const value = missing.reduce((s, p) => s + Math.abs(p.marketValue), 0);
      warnings.push({
        kind: 'sem_emissor',
        text: `${missing.length} ativo(s) sem emissor no cadastro, somando ${brl(value)}: ficam fora da regra por emissor até o emissor ser cadastrado.`,
        count: missing.length,
        value: round(value, 2),
      });
    }
    const gross = positions.reduce((s, p) => s + Math.abs(p.marketValue), 0);
    const grossPct = pct(gross, netAssets);
    if (grossPct > OVERSIZE_PCT) {
      warnings.push({
        kind: 'carteira_maior_que_a_base',
        text: `A carteira lida soma ${grossPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do PL da base. Se o arquivo de uma subclasse traz a carteira do fundo inteiro, configure o fundo para ser avaliado como "fundo inteiro".`,
        count: null,
        value: round(grossPct, 2),
      });
    }
  }

  const broken = checks.filter((c) => c.status === 'rompida');
  return {
    checks,
    warnings,
    breaches: broken.length,
    blocking: broken.filter((c) => c.severity === 'bloqueante').length,
  };
}

export interface KnownBreach {
  id: string;
  ruleKey: string;
  /** `aberto` ou `excecao`. */
  status: string;
  lastDate: string;
  exceptionUntil: string | null;
}

export interface BreachPlan {
  /** Regras rompidas sem rompimento conhecido: abrem. */
  open: AssessedCheck[];
  /** Rompimentos que continuam; `expired` = a exceção venceu e ele volta para a fila. */
  keep: { id: string; check: AssessedCheck; expired: boolean }[];
  /** Rompimentos que a execução deixou de ver: resolvidos. */
  resolve: string[];
}

/**
 * Leva os rompimentos conhecidos da base ao que a execução achou. A execução sobre uma carteira
 * anterior à última vista não resolve nada: ela não sabe o que veio depois. A exceção vence
 * pelo calendário (o dia da avaliação), não pela data da carteira.
 */
export function planBreaches(
  known: KnownBreach[],
  checks: AssessedCheck[],
  dates: { baseDate: string; today: string },
): BreachPlan {
  const byRule = new Map(known.map((b) => [b.ruleKey, b]));
  const plan: BreachPlan = { open: [], keep: [], resolve: [] };
  const broken = new Set<string>();
  for (const check of checks) {
    if (check.status !== 'rompida') continue;
    broken.add(check.ruleKey);
    const existing = byRule.get(check.ruleKey);
    if (!existing) {
      plan.open.push(check);
      continue;
    }
    const expired =
      existing.status === 'excecao' &&
      existing.exceptionUntil !== null &&
      existing.exceptionUntil < dates.today;
    plan.keep.push({ id: existing.id, check, expired });
  }
  for (const b of known) {
    if (!broken.has(b.ruleKey) && b.lastDate <= dates.baseDate) plan.resolve.push(b.id);
  }
  return plan;
}
