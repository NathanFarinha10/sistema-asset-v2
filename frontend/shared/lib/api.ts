// Cliente HTTP da API do Highpar CRM. Autenticação por cookie httpOnly:
// todas as requisições usam credentials: 'include'.

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '';
const API_BASE_URL = API_URL;

// Erro de validação campo-a-campo devolvido pela API.
export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  details: ApiErrorDetail[];
  // Código de negócio da API (ex.: 'KAMINO_CLIENT_SYNC_FAILED',
  // 'INVALID_STAGE_TRANSITION') — permite mensagens precisas por cenário.
  code?: string;
  constructor(message: string, status: number, details: ApiErrorDetail[] = [], code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

// Extrai os erros de validação. Aceita tanto as chaves em inglês (field/message)
// quanto em português (campo/mensagem) — a API do CRM usa as em português.
function extractDetails(err: Record<string, unknown>): ApiErrorDetail[] {
  const raw = (err.details ?? err.errors ?? err.fields) as unknown;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((d): ApiErrorDetail => {
      if (typeof d === 'string') return { field: '', message: d };
      if (d && typeof d === 'object') {
        const o = d as Record<string, unknown>;
        const field = o.field ?? o.path ?? o.campo;
        const message = o.message ?? o.mensagem;
        return {
          field: typeof field === 'string' ? field : '',
          message: typeof message === 'string' ? message : '',
        };
      }
      return { field: '', message: '' };
    })
    .filter((d) => d.message);
}

async function extractError(
  response: Response,
  fallback: string
): Promise<{ message: string; details: ApiErrorDetail[]; code?: string }> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object') {
      const obj = body as Record<string, unknown>;
      const err = obj.error as Record<string, unknown> | undefined;
      const base =
        (err && typeof err.message === 'string' && err.message) ||
        (typeof obj.message === 'string' && obj.message) ||
        fallback;
      const details = extractDetails(err ?? obj);
      const rawCode = err?.code ?? obj.code;
      const code = typeof rawCode === 'string' ? rawCode : undefined;
      const message =
        details.length > 0 ? `${base}: ${details.map((d) => d.message).join('; ')}` : base;
      return { message, details, code };
    }
  } catch {
    // sem corpo JSON — usa o fallback
  }
  return { message: fallback, details: [] };
}

interface ApiOptions extends RequestInit {
  fallbackError?: string;
}

// Handler global de sessão expirada (401). Registrado pela camada de auth para
// deslogar e mandar ao login. Mantém este módulo agnóstico de cookies/rotas.
type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { fallbackError, headers, body, ...rest } = options;
  // Em upload (FormData) o browser define o Content-Type com boundary — não forçar JSON.
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    body,
    credentials: 'include',
    headers: {
      ...(body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(headers ?? {}),
    },
  });

  if (!response.ok) {
    const { message, details, code } = await extractError(
      response,
      fallbackError ?? 'Erro ao comunicar com o servidor.'
    );
    // 401 fora das rotas de autenticação = sessão expirada → logout global.
    // Em /auth/* um 401 é credencial inválida e fica a cargo do formulário.
    if (response.status === 401 && !path.startsWith('/auth/')) {
      unauthorizedHandler?.();
    }
    throw new ApiError(message, response.status, details, code);
  }

  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// Como apiFetch, mas devolve o corpo como Blob — para baixar planilhas/arquivos da
// API do CRM (mantém a autenticação por cookie).
export async function apiFetchBlob(path: string, options: ApiOptions = {}): Promise<Blob> {
  const { fallbackError, headers, body, ...rest } = options;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    body,
    credentials: 'include',
    headers: {
      ...(headers ?? {}),
    },
  });
  if (!response.ok) {
    const { message, details, code } = await extractError(
      response,
      fallbackError ?? 'Não foi possível baixar o arquivo.'
    );
    if (response.status === 401 && !path.startsWith('/auth/')) {
      unauthorizedHandler?.();
    }
    throw new ApiError(message, response.status, details, code);
  }
  return response.blob();
}

export interface Paginacao {
  pagina?: number;
  total?: number;
  total_paginas?: number;
}

// Lê só o total de uma rota paginada (sem trazer os registros). Usado para as
// contagens dos cards direto da API (por_pagina=1 retorna o total na paginação).
export async function apiFetchTotal(path: string): Promise<number> {
  const sep = path.includes('?') ? '&' : '?';
  const data = await apiFetch<Record<string, unknown>>(`${path}${sep}por_pagina=1&pagina=1`);
  return (data?.paginacao as Paginacao | undefined)?.total ?? 0;
}

export interface ListOptions {
  firstPageOnly?: boolean;
}

// Resultado de UMA página de uma rota paginada.
export interface PageResult<T> {
  items: T[];
  total: number;
  totalPaginas: number;
  pagina: number;
}

// Lê UMA página de uma rota paginada, devolvendo os itens e a paginação. `listKey`
// é a chave do array no corpo (ex.: 'clients', 'leads'); `query` traz os filtros e
// a paginação já montados (pagina/por_pagina inclusos).
export async function apiFetchPage<T>(
  path: string,
  listKey: string,
  query: URLSearchParams
): Promise<PageResult<T>> {
  const sep = path.includes('?') ? '&' : '?';
  const data = await apiFetch<Record<string, unknown>>(`${path}${sep}${query.toString()}`);
  const items = (data?.[listKey] as T[] | undefined) ?? [];
  const paginacao = data?.paginacao as Paginacao | undefined;
  return {
    items,
    total: paginacao?.total ?? items.length,
    totalPaginas: paginacao?.total_paginas ?? 1,
    pagina: paginacao?.pagina ?? 1,
  };
}

// Busca TODAS as páginas de uma rota paginada preservando os filtros de `baseQuery`
// (por_pagina fixado em 100 para reduzir o número de idas ao servidor). Usado quando
// o conjunto filtrado é pequeno e precisa ser combinado no cliente (ex.: unir os
// papéis de um mesmo responsável). `baseQuery` não deve conter pagina/por_pagina.
export async function apiFetchAllPages<T>(
  path: string,
  listKey: string,
  baseQuery: URLSearchParams
): Promise<T[]> {
  const out: T[] = [];
  let pagina = 1;
  // Limite de segurança para não entrar em loop caso a paginação venha estranha.
  const MAX_PAGINAS = 1000;
  while (pagina <= MAX_PAGINAS) {
    const query = new URLSearchParams(baseQuery);
    query.set('por_pagina', '100');
    query.set('pagina', String(pagina));
    const { items, totalPaginas } = await apiFetchPage<T>(path, listKey, query);
    out.push(...items);
    if (items.length === 0 || pagina >= totalPaginas) break;
    pagina += 1;
  }
  return out;
}

// Busca TODAS as páginas de um endpoint paginado (por_pagina máx. 100), juntando
// os itens. Evita a contagem capada em 100 quando há muitos registros (ex.: após
// migração). `listKey` é a chave do array no corpo (ex.: 'clients', 'leads').
export async function apiFetchAll<T>(
  path: string,
  listKey: string,
  opts?: ListOptions
): Promise<T[]> {
  const out: T[] = [];
  const sep = path.includes('?') ? '&' : '?';
  let pagina = 1;
  // Limite de segurança para não entrar em loop caso a paginação venha estranha.
  const MAX_PAGINAS = 1000;
  while (pagina <= MAX_PAGINAS) {
    const data = await apiFetch<Record<string, unknown>>(
      `${path}${sep}por_pagina=100&pagina=${pagina}`
    );
    const items = (data?.[listKey] as T[] | undefined) ?? [];
    out.push(...items);
    // Modo "primeira página": retorna logo os 100 iniciais (carregamento rápido).
    if (opts?.firstPageOnly) break;
    const totalPaginas = (data?.paginacao as Paginacao | undefined)?.total_paginas ?? 1;
    if (items.length === 0 || pagina >= totalPaginas) break;
    pagina += 1;
  }
  return out;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  return apiFetch<T>(path, {
    ...init,
    headers: init?.headers,
  });
}
