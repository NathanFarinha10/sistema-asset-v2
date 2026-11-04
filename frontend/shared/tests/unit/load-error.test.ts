import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const API_URL = 'http://localhost:3001';

// `API_URL` é lido quando o módulo carrega — por isso o import é dinâmico, depois
// de o ambiente estar montado.
process.env.NEXT_PUBLIC_API_URL = API_URL;
const { ApiError } = await import('@/shared/lib/api');
const { loadErrorMessage } = await import('@/shared/lib/load-error');

function zodError(): z.ZodError {
  const result = z.string().safeParse(42);
  if (result.success) throw new Error('esperava falha de validação');
  return result.error;
}

describe('loadErrorMessage', () => {
  it('aponta o banco quando a API responde 500, sem culpar o backend parado', () => {
    const message = loadErrorMessage(
      'as solicitações',
      new ApiError('Erro interno do servidor', 500, [], 'INTERNAL_SERVER_ERROR')
    );

    expect(message).toContain('as solicitações');
    expect(message).toContain('500');
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('está em execução');
  });

  it('trata 401 como sessão expirada', () => {
    expect(loadErrorMessage('as jornadas', new ApiError('Token ausente', 401))).toBe(
      'Sua sessão expirou. Faça login novamente.'
    );
  });

  it('repassa a mensagem da API nos demais erros HTTP', () => {
    const message = loadErrorMessage('as esteiras', new ApiError('Jornada não encontrada', 404));

    expect(message).toBe('Não foi possível carregar as esteiras: Jornada não encontrada');
  });

  it('identifica resposta fora do contrato', () => {
    const message = loadErrorMessage('as atividades', zodError());

    expect(message).toBe(
      'Não foi possível carregar as atividades: a API devolveu dados fora do formato esperado.'
    );
  });

  it('só fala em backend parado quando não houve resposta alguma', () => {
    const message = loadErrorMessage('as solicitações', new TypeError('Failed to fetch'));

    expect(message).toContain(API_URL);
    expect(message).toContain('Verifique se o backend está em execução.');
  });

  it('usa uma mensagem neutra para falhas desconhecidas', () => {
    expect(loadErrorMessage('as jornadas', new Error('boom'))).toBe(
      'Não foi possível carregar as jornadas. Tente novamente.'
    );
  });

  it('avisa quando NEXT_PUBLIC_API_URL não está configurada', async () => {
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_API_URL;
    const { loadErrorMessage: withoutApiUrl } = await import('@/shared/lib/load-error');

    expect(withoutApiUrl('as solicitações', new Error('boom'))).toContain('NEXT_PUBLIC_API_URL');

    process.env.NEXT_PUBLIC_API_URL = API_URL;
    vi.resetModules();
  });
});
