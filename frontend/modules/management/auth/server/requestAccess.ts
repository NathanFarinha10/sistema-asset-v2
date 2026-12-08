import { cookies } from 'next/headers';
import { cache } from 'react';

import { registerCapabilityResolver, type Capability } from '../capabilities';
import { myAccessSchema } from '../schemas/access.schemas';
import { NO_PAGE_OVERRIDES, type PageOverrides } from '../access';
import type { Role } from '../types/auth.types';

/**
 * O acesso de quem faz o pedido, carregado da API uma vez por pedido: as capacidades que a
 * pessoa tem no papel ativo (padrão, ajustes do Administrador e exceção dela) e as páginas que
 * o Administrador ajustou para o papel. Só roda no servidor.
 *
 * Se a API não responder, a tela segue o padrão do código (`capabilities.ts`, `access.ts`): o
 * acesso nunca trava a tela, e quem decide de verdade é a API.
 */
export interface RequestAccess {
  role: Role;
  /** Nulo quando a API não respondeu: vale o padrão do código. */
  capabilities: ReadonlySet<string> | null;
  pages: PageOverrides;
}

const API_URL = process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? '';

const perRequest = cache(
  (): { loading: Promise<RequestAccess> | null; access: RequestAccess | null } => ({
    loading: null,
    access: null,
  })
);

async function fetchAccess(role: Role): Promise<RequestAccess> {
  const fallback: RequestAccess = { role, capabilities: null, pages: NO_PAGE_OVERRIDES };
  if (!API_URL) return fallback;
  try {
    const store = await cookies();
    const response = await fetch(
      `${API_URL}/management/access/me?papel=${encodeURIComponent(role)}`,
      {
        headers: { cookie: store.toString() },
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!response.ok) return fallback;
    const parsed = myAccessSchema.safeParse(await response.json());
    if (!parsed.success) return fallback;
    return {
      role,
      capabilities: new Set(parsed.data.capacidades),
      pages: { visible: parsed.data.paginas.visiveis, hidden: parsed.data.paginas.ocultas },
    };
  } catch {
    return fallback;
  }
}

/** Carrega (uma vez por pedido) e devolve o acesso do papel ativo. */
export function loadRequestAccess(role: Role): Promise<RequestAccess> {
  const store = perRequest();
  store.loading ??= fetchAccess(role).then((access) => {
    store.access = access;
    return access;
  });
  return store.loading;
}

// `canDo` é síncrono: lê o que o pedido já carregou (a página espera `getHubContext` antes).
registerCapabilityResolver((role: Role, capability: Capability) => {
  const access = perRequest().access;
  if (!access || access.role !== role || access.capabilities === null) return undefined;
  return access.capabilities.has(capability);
});
