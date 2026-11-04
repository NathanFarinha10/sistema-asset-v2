// Mensagem de erro das telas que carregam dados da API. Cada causa tem uma saída
// diferente para quem está montando o CRM — dizer sempre "verifique se o backend
// está em execução" manda a pessoa olhar o lugar errado quando o backend está no
// ar e quem está fora é o banco.

import { ZodError } from 'zod';

import { API_URL, ApiError } from './api';

// `fetch` só rejeita quando a requisição não chega a ter resposta: servidor fora
// do ar, DNS, CORS bloqueado. Qualquer status HTTP vira `ApiError`.
function isNetworkFailure(error: unknown): boolean {
  return error instanceof TypeError;
}

/**
 * Traduz a falha de um carregamento em uma frase que aponta a causa real.
 * `resource` é o complemento em português, com artigo: `'as solicitações'`.
 */
export function loadErrorMessage(resource: string, error: unknown): string {
  const base = `Não foi possível carregar ${resource}`;

  // Sem `NEXT_PUBLIC_API_URL` a chamada vai para a própria origem do Next, que
  // nunca serve a API do CRM — então qualquer falha aqui é falta de configuração.
  if (!API_URL) {
    return `${base}: a variável NEXT_PUBLIC_API_URL não está configurada, então o frontend não sabe onde encontrar a API. Copie o .env.local.example para .env.local.`;
  }

  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Sua sessão expirou. Faça login novamente.';
    }
    if (error.status >= 500) {
      return `${base}: a API respondeu ${error.status}. O backend está no ar — verifique o banco de dados (DATABASE_URL) e o log do servidor.`;
    }
    return `${base}: ${error.message}`;
  }

  if (error instanceof ZodError) {
    return `${base}: a API devolveu dados fora do formato esperado.`;
  }

  if (isNetworkFailure(error)) {
    return `${base}: não houve resposta de ${API_URL}. Verifique se o backend está em execução.`;
  }

  return `${base}. Tente novamente.`;
}
