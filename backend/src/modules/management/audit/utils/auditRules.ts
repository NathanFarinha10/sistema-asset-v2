/**
 * Regras da trilha de auditoria (Gestão › Auditoria): funções puras, sem banco nem `req/res`.
 *
 * A trilha é só de acréscimo e não guarda o conteúdo enviado: guarda quem, quando, o quê, onde e
 * com que resultado. Uma escrita (POST, PUT, PATCH, DELETE) feita por pessoa logada vira uma
 * linha `acao`; entrar, sair e mexer na senha viram `acesso`.
 */

export const AUDIT_KINDS = [
  { id: 'acao', label: 'Ação' },
  { id: 'acesso', label: 'Acesso' },
] as const;
export const AUDIT_KIND_IDS = ['acao', 'acesso'] as const;
export type AuditKind = (typeof AUDIT_KIND_IDS)[number];

export const AUDIT_OUTCOMES = [
  { id: 'ok', label: 'Feita' },
  { id: 'recusada', label: 'Recusada' },
  { id: 'erro', label: 'Com erro' },
] as const;
export const AUDIT_OUTCOME_IDS = ['ok', 'recusada', 'erro'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOME_IDS)[number];

/** `2xx` e `3xx` deram certo; `4xx` a API recusou; `5xx` falhou. */
export function outcomeOf(statusCode: number): AuditOutcome {
  if (statusCode >= 500) return 'erro';
  if (statusCode >= 400) return 'recusada';
  return 'ok';
}

export const WRITE_METHODS: readonly string[] = ['POST', 'PUT', 'PATCH', 'DELETE'];

export const isWriteMethod = (method: string) => WRITE_METHODS.includes(method.toUpperCase());

/** O módulo da API, como a pessoa o conhece. Quem não está aqui aparece pelo próprio caminho. */
export const AREA_LABELS: Record<string, string> = {
  auth: 'Acesso',
  permissions: 'Papéis',
  users: 'Usuários e Acessos',
  'management/organization': 'Organização',
  'management/panels': 'Painéis salvos',
  'management/metrics': 'Catálogo de métricas',
  'management/audit': 'Auditoria',
  'management/access': 'Permissões de acesso',
  'opportunity/products': 'Novos produtos',
  'opportunity/pipelines': 'Funis de oportunidades',
  'opportunity/investor-relations': 'Relações com Investidores',
  'registration/instruments': 'Instrumentos',
  'registration/funds': 'Fundos',
  'registration/issuers': 'Emissores',
  'registration/people': 'Pessoas',
  'registration/managers': 'Gestoras',
  'registration/providers': 'Prestadores',
  'registration/classifications': 'Classificações',
  'registration/market': 'Mercado',
  'registration/sources': 'Fontes',
  'investment/ingestion': 'Ingestão',
  // Módulo removido em 14/12/2026; o rótulo fica para a trilha de auditoria histórica.
  'investment/ledger': 'Livro de transações',
  'investment/funds': 'Fundos da casa',
  'investment/assets': 'Ativos',
  'investment/real-estate': 'Imóveis',
  'investment/real-estate-equity': 'Real Estate Equity',
  'investment/underlyings': 'Crédito e lastros',
  'investment/trading': 'Trading',
  'investment/closing': 'Fechamento',
  // Módulo removido em 14/12/2026; o rótulo fica para a trilha de auditoria histórica.
  'investment/reconciliation': 'Reconciliação',
  'investment/events': 'Eventos',
  'investment/performance': 'Performance',
  'investment/compliance': 'Enquadramento',
  'investment/liquidity': 'Liquidez',
  'investment/risk': 'Risco',
  'investment/liabilities': 'Passivo',
  'investment/capital-flows': 'Fluxos de capital',
  'investment/prices': 'Preços',
  'task/queues': 'Filas de Atividades',
  'task/agenda': 'Agenda',
  'task/approvals': 'Aprovações',
  'task/alerts': 'Alertas',
  'task/requests': 'Solicitações',
};

export const areaLabel = (area: string | null | undefined) =>
  area ? (AREA_LABELS[area] ?? area) : null;

const METHOD_VERBS: Record<string, string> = {
  POST: 'Registrou',
  PUT: 'Alterou',
  PATCH: 'Alterou',
  DELETE: 'Excluiu',
};

export interface RouteInput {
  method: string;
  /** O caminho real da requisição, sem a query (`/opportunity/investor-relations/parties/…`). */
  pathname: string;
  /** O caminho da rota que a atendeu, dentro do módulo (`/parties/:id/stage`). */
  routePath: string;
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Separa o caminho real em onde o módulo está montado e os parâmetros da rota. O Express desfaz
 * `baseUrl` e `params` quando um erro sobe pelos roteadores; o caminho real não muda, então é
 * dele que sai o resultado.
 */
export function splitPath(
  pathname: string,
  routePath: string,
): { baseUrl: string; params: Record<string, string> } {
  const names: string[] = [];
  const pattern = trimSlashes(routePath)
    .split('/')
    .filter((segment) => segment !== '')
    .map((segment) => {
      if (segment.startsWith(':')) {
        names.push(segment.slice(1));
        return '([^/]+)';
      }
      return escapeRegex(segment);
    })
    .join('/');
  const clean = pathname.replace(/\/+$/, '');
  const match = new RegExp(pattern === '' ? '^(.*)$' : `^(.*?)/${pattern}$`).exec(clean);
  if (!match) return { baseUrl: '', params: {} };
  const params: Record<string, string> = {};
  names.forEach((name, index) => {
    const value = match[index + 2];
    if (value !== undefined) params[name] = decodeURIComponent(value);
  });
  return { baseUrl: match[1] ?? '', params };
}

export interface RouteDescription {
  action: string;
  summary: string;
  area: string | null;
  entity: string | null;
  entityId: string | null;
}

const trimSlashes = (value: string) => value.replace(/^\/+|\/+$/g, '');

/**
 * O que uma escrita foi, a partir da rota que a atendeu (nunca do conteúdo). O recurso é o
 * primeiro trecho fixo do caminho; o id é o parâmetro `id` ou, na falta dele, o primeiro.
 */
export function describeRoute(input: RouteInput): RouteDescription {
  const method = input.method.toUpperCase();
  const { baseUrl, params } = splitPath(input.pathname, input.routePath);
  const area = trimSlashes(baseUrl) || null;
  const literals = trimSlashes(input.routePath)
    .split('/')
    .filter((segment) => segment !== '' && !segment.startsWith(':'));
  const entityId = params.id ?? Object.values(params)[0] ?? null;
  const verb = METHOD_VERBS[method] ?? 'Executou';
  const where = areaLabel(area);
  return {
    action: `${method} ${baseUrl}${input.routePath === '/' ? '' : input.routePath}`,
    summary: where ? `${verb} · ${where}` : verb,
    area,
    entity: literals[0] ?? null,
    entityId,
  };
}
