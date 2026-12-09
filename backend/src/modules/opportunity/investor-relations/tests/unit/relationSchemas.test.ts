import { describe, expect, it } from 'vitest';

import { deleteBodySchema } from '../../schemas/relationSchemas';

describe('deleteBodySchema', () => {
  it('pede o motivo da exclusão', () => {
    expect(deleteBodySchema.safeParse({}).success).toBe(false);
    expect(deleteBodySchema.safeParse({ motivo: '  ab ' }).success).toBe(false);
  });

  it('aceita o motivo e tira os espaços das pontas', () => {
    const parsed = deleteBodySchema.parse({ motivo: '  Cadastro duplicado  ' });
    expect(parsed.motivo).toBe('Cadastro duplicado');
  });
});
