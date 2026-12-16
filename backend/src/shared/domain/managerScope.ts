/**
 * Escopo por gestora (ADR 0006, adendo de 16/12/2026). Cada pessoa é membro de uma ou mais
 * gestoras (a participação na unidade `gestora` do organograma) e isso decide de quais
 * fundos ela vê as tarefas e age. Quem não tem vínculo nenhum não enxerga nada de gestora,
 * a não ser que tenha o acesso explícito a todas (`scopeAll`) ou um papel que o dá.
 *
 * Função pura: sem banco nem `req/res`. Quem lê o banco é `shared/database/managerScope.ts`.
 */

/** Os papéis que enxergam todas as gestoras, sem depender do cadastro de participação. */
export const ALL_MANAGERS_ROLES: readonly string[] = ['Administrador', 'Desenvolvimento'];

export interface ManagerScope {
  userId: string;
  /** Enxerga todas as gestoras (papel ou acesso explícito). */
  all: boolean;
  /** CNPJ (14 dígitos) das gestoras de que a pessoa é membro hoje. */
  managerCnpjs: readonly string[];
}

export interface ScopeInput {
  userId: string;
  permissions: readonly string[];
  /** O acesso explícito "todas as gestoras" do cadastro do usuário. */
  scopeAll: boolean;
  managerCnpjs: readonly string[];
}

export function buildManagerScope(input: ScopeInput): ManagerScope {
  const byRole = input.permissions.some((permission) => ALL_MANAGERS_ROLES.includes(permission));
  return {
    userId: input.userId,
    all: byRole || input.scopeAll,
    managerCnpjs: [...new Set(input.managerCnpjs)].sort(),
  };
}

/** A gestora (pelo CNPJ) está no escopo? Fundo sem gestora conhecida só aparece para "todas". */
export function managerInScope(scope: ManagerScope, managerCnpj: string | null): boolean {
  if (scope.all) return true;
  return managerCnpj !== null && scope.managerCnpjs.includes(managerCnpj);
}

/**
 * A tarefa está no escopo? A tarefa de um fundo segue a gestora do fundo. A que não tem fundo
 * não pertence a gestora nenhuma: só quem a criou ou está com ela (e quem vê todas) a enxerga.
 */
export function itemInScope(
  scope: ManagerScope,
  item: {
    fundId: string | null;
    managerCnpj: string | null;
    createdBy: string | null;
    assigneeId: string | null;
  },
): boolean {
  if (scope.all) return true;
  if (item.fundId === null) {
    return item.createdBy === scope.userId || item.assigneeId === scope.userId;
  }
  return managerInScope(scope, item.managerCnpj);
}

export const OUT_OF_SCOPE_MESSAGE =
  'Este item é de uma gestora de que você não faz parte. Peça à Gestão para incluí-lo na gestora.';

export const FUND_OUT_OF_SCOPE_MESSAGE =
  'Este fundo é de uma gestora de que você não faz parte. Peça à Gestão para incluí-lo na gestora.';

/**
 * O fundo está entre os que o escopo alcança? `allowed` vem de `fundIdsInScope`: nulo quer dizer
 * "todas" (nada a filtrar). Serve para filtrar listas e linhas que carregam o id do fundo.
 */
export function fundAllowed(allowed: ReadonlySet<string> | null, fundId: string | null): boolean {
  if (allowed === null) return true;
  return fundId !== null && allowed.has(fundId);
}

/** Mantém só as linhas dos fundos que o escopo alcança (`allowed` nulo = todas). */
export function filterByFund<T>(
  rows: readonly T[],
  allowed: ReadonlySet<string> | null,
  fundIdOf: (row: T) => string | null,
): T[] {
  return allowed === null ? [...rows] : rows.filter((row) => fundAllowed(allowed, fundIdOf(row)));
}

/**
 * Cruza os fundos pedidos com os que o escopo alcança. `allowed` vem de `fundIdsInScope`: nulo quer
 * dizer "todas as gestoras" (nada a restringir). Sem pedido, vale tudo o que o escopo alcança;
 * devolve `undefined` quando não há pedido nem restrição (a consulta cobre todos os fundos).
 */
export function restrictFundIds(
  requested: readonly string[] | undefined,
  allowed: ReadonlySet<string> | null,
): string[] | undefined {
  if (allowed === null) return requested ? [...requested] : undefined;
  if (requested === undefined) return [...allowed];
  return requested.filter((fundId) => allowed.has(fundId));
}
