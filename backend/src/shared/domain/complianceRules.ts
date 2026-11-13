/**
 * O motor de regras de enquadramento (pacotes esteira-e-comite e controle). Um só: o pré-trade
 * avalia a carteira projetada e o enquadramento avalia a carteira do dia com a mesma função
 * (regra 1 do pacote controle). Puro, sem banco. Promovido a `shared/` porque a esteira e o
 * enquadramento o usam e um módulo não importa o outro.
 *
 * O que mudou em relação ao sistema anterior, que tinha três motores de limite:
 * - uma tolerância só (0,1 p.p.);
 * - concentração mede tamanho, não direção: a exposição é compensada dentro do grupo (emissor,
 *   indexador, ativo) e depois tomada em módulo (regra 6);
 * - a regra por ativo soma os lotes do mesmo instrumento quando a posição diz qual é o
 *   instrumento (`assetKey`); sem a chave, cada linha é um ativo, como era;
 * - os cinco maiores emissores (antes um limite do relatório de risco) viraram um tipo de regra.
 */
export const COMPLIANCE_ENGINE_VERSION = '1.1.0';

/** Tolerância das regras de enquadramento, em pontos percentuais do PL. */
export const RULE_TOLERANCE_PP = 0.1;

export const RULE_KINDS = [
  'segment_min',
  'segment_max',
  'issuer_max',
  'indexador_max',
  'asset_max',
  'top_issuers_max',
] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

export const RULE_KIND_LABELS: Record<RuleKind, string> = {
  segment_min: 'Mínimo num segmento',
  segment_max: 'Máximo num segmento',
  issuer_max: 'Máximo por emissor',
  indexador_max: 'Máximo por indexador',
  asset_max: 'Máximo por ativo',
  top_issuers_max: 'Máximo nos maiores emissores',
};

export const RULE_SOURCES = ['cvm175', 'anbima', 'regulamento', 'interno'] as const;
export type RuleSource = (typeof RULE_SOURCES)[number];
export const RULE_SOURCE_LABELS: Record<RuleSource, string> = {
  cvm175: 'CVM 175',
  anbima: 'ANBIMA',
  regulamento: 'Regulamento',
  interno: 'Interno',
};

export const RULE_SEVERITIES = ['bloqueante', 'alerta'] as const;
export type RuleSeverity = (typeof RULE_SEVERITIES)[number];

/** A posição como a regra a lê. A do pré-trade tem os mesmos campos, e mais alguns. */
export interface RulePosition {
  segment: string;
  description: string;
  issuer: string | null;
  indexer: string | null;
  marketValue: number;
  /** O instrumento do cadastro: os lotes do mesmo papel somam na regra por ativo. */
  assetKey?: string | null;
  /** O nome do emissor, para a tela. */
  issuerLabel?: string | null;
}

export interface ComplianceRule {
  id: string;
  name: string;
  kind: RuleKind;
  /** Segmento, emissor ou indexador; nos maiores emissores, quantos (padrão 5). */
  target: string | null;
  limitPct: number;
  direction: 'max' | 'min';
  severity: RuleSeverity;
  source: RuleSource;
  active: boolean;
}

export interface RuleCheck extends ComplianceRule {
  actual: number;
  ok: boolean;
}

const pct = (value: number, base: number): number => (base ? (value / base) * 100 : 0);

const template = (
  name: string,
  kind: RuleKind,
  target: string | null,
  limitPct: number,
  direction: 'max' | 'min',
  severity: RuleSeverity,
  source: RuleSource,
): ComplianceRule => ({
  id: `tpl:${kind}:${target ?? 'all'}`,
  name,
  kind,
  target,
  limitPct,
  direction,
  severity,
  source,
  active: true,
});

/** O id de uma regra-modelo começa assim; a regra cadastrada tem o id do banco. */
export const isTemplate = (rule: { id: string }): boolean => rule.id.startsWith('tpl:');

/**
 * Regras-modelo por perfil. São ponto de partida, não o regulamento de nenhum fundo, e a
 * "fonte" delas é um rótulo do sistema anterior, sem artigo nem cláusula conferidos (pacote
 * controle, pergunta 1): a tela as marca como modelo, com a origem a confirmar.
 */
export function ruleTemplates(profile: string): ComplianceRule[] {
  const base = [
    template('Concentração máxima por emissor', 'issuer_max', null, 20, 'max', 'alerta', 'anbima'),
    template('Concentração máxima por ativo', 'asset_max', null, 20, 'max', 'alerta', 'interno'),
  ];
  if (profile === 'FIDC') {
    base.unshift(
      template(
        'Mínimo em direitos creditórios',
        'segment_min',
        'credito_privado',
        50,
        'min',
        'bloqueante',
        'cvm175',
      ),
    );
  }
  return base;
}

/**
 * As regras que valem: as cadastradas, mais os modelos que nenhuma cadastrada substitui. A
 * regra cadastrada do mesmo tipo e alvo vence o modelo, porque o regulamento do fundo é mais
 * específico do que o ponto de partida.
 */
export function effectiveRules(
  templates: ComplianceRule[],
  registered: ComplianceRule[],
): ComplianceRule[] {
  const covered = new Set(registered.filter((r) => r.active).map((r) => `${r.kind}|${r.target}`));
  return [...templates.filter((t) => !covered.has(`${t.kind}|${t.target}`)), ...registered];
}

export interface ExposureGroup {
  key: string;
  label: string;
  /** Exposição compensada dentro do grupo. */
  value: number;
}

const groupBy = (
  positions: RulePosition[],
  key: (p: RulePosition, index: number) => string | null,
  label: (p: RulePosition) => string,
): ExposureGroup[] => {
  const groups = new Map<string, ExposureGroup>();
  positions.forEach((p, index) => {
    const k = key(p, index);
    if (!k) return;
    const group = groups.get(k);
    if (group) group.value += p.marketValue;
    else groups.set(k, { key: k, label: label(p), value: p.marketValue });
  });
  return [...groups.values()].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
};

/** Quantos emissores entram na regra dos maiores emissores. */
export const topCount = (rule: { target: string | null }): number => {
  const n = Number(rule.target);
  return Number.isInteger(n) && n > 0 ? n : 5;
};

/**
 * Os grupos que a regra mede, do maior para o menor em módulo: o segmento, os emissores, os
 * indexadores ou os ativos. É daqui que saem o número da regra e quem o compõe.
 */
export function ruleExposures(rule: ComplianceRule, positions: RulePosition[]): ExposureGroup[] {
  switch (rule.kind) {
    case 'segment_min':
    case 'segment_max':
      return groupBy(
        positions.filter((p) => p.segment === rule.target),
        (p, index) => p.assetKey ?? `linha:${index}`,
        (p) => p.description,
      );
    case 'issuer_max':
    case 'top_issuers_max':
      return groupBy(
        positions,
        (p) => p.issuer?.trim() || null,
        (p) => p.issuerLabel ?? p.issuer ?? '',
      );
    case 'indexador_max':
      return groupBy(
        positions,
        (p) => p.indexer?.trim() || null,
        (p) => p.indexer ?? '',
      );
    case 'asset_max':
      return groupBy(
        positions.filter((p) => p.segment !== 'caixa'),
        (p, index) => p.assetKey ?? `linha:${index}`,
        (p) => p.description,
      );
  }
}

/** O número da regra, em % do PL. */
export function ruleActual(rule: ComplianceRule, positions: RulePosition[], netWorth: number) {
  const groups = ruleExposures(rule, positions);
  const size = (g: ExposureGroup | undefined) => Math.abs(g?.value ?? 0);
  switch (rule.kind) {
    case 'segment_min':
    case 'segment_max':
      // O segmento é um total só, com o sinal: um vendido reduz o que há no segmento.
      return pct(
        groups.reduce((s, g) => s + g.value, 0),
        netWorth,
      );
    case 'issuer_max':
    case 'indexador_max':
      return pct(
        size(rule.target ? groups.find((g) => g.key === rule.target) : groups[0]),
        netWorth,
      );
    case 'asset_max':
      return pct(size(groups[0]), netWorth);
    case 'top_issuers_max':
      return pct(
        groups.slice(0, topCount(rule)).reduce((s, g) => s + Math.abs(g.value), 0),
        netWorth,
      );
  }
}

/** A regra passa? Com a tolerância de 0,1 p.p. */
export const withinLimit = (rule: ComplianceRule, actual: number): boolean =>
  rule.direction === 'max'
    ? actual <= rule.limitPct + RULE_TOLERANCE_PP
    : actual >= rule.limitPct - RULE_TOLERANCE_PP;

/** Avalia as regras ativas contra a carteira. */
export function evaluateRules(
  rules: ComplianceRule[],
  positions: RulePosition[],
  netWorth: number,
): RuleCheck[] {
  return rules
    .filter((r) => r.active)
    .map((r) => {
      const actual = ruleActual(r, positions, netWorth);
      return { ...r, actual, ok: withinLimit(r, actual) };
    });
}
