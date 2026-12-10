import { describe, expect, it } from 'vitest';

import {
  provisionAliasBodySchema,
  provisionAliasParamsSchema,
} from '../../schemas/fundOverviewSchemas';

const FUND = '2e455aa8-94b2-4356-a292-f864dd140a13';

describe('apelido do código de provisão', () => {
  it('o apelido vem aparado', () => {
    expect(provisionAliasBodySchema.parse({ apelido: '  Taxa de gestão  ' })).toEqual({
      apelido: 'Taxa de gestão',
    });
  });

  it('vazio ou nulo limpa o apelido', () => {
    expect(provisionAliasBodySchema.parse({ apelido: '   ' }).apelido).toBeNull();
    expect(provisionAliasBodySchema.parse({ apelido: null }).apelido).toBeNull();
  });

  it('o apelido tem no máximo 60 caracteres', () => {
    expect(provisionAliasBodySchema.safeParse({ apelido: 'a'.repeat(60) }).success).toBe(true);
    expect(provisionAliasBodySchema.safeParse({ apelido: 'a'.repeat(61) }).success).toBe(false);
  });

  it('o apelido é obrigatório no corpo: ausente não limpa em silêncio', () => {
    expect(provisionAliasBodySchema.safeParse({}).success).toBe(false);
  });

  it('o código vem aparado, não é vazio e tem até 40 caracteres', () => {
    expect(provisionAliasParamsSchema.parse({ id: FUND, codigo: ' 34 ' }).codigo).toBe('34');
    expect(provisionAliasParamsSchema.safeParse({ id: FUND, codigo: '  ' }).success).toBe(false);
    expect(provisionAliasParamsSchema.safeParse({ id: FUND, codigo: 'x'.repeat(41) }).success).toBe(
      false,
    );
  });

  it('o fundo é um uuid', () => {
    expect(provisionAliasParamsSchema.safeParse({ id: 'abc', codigo: '34' }).success).toBe(false);
  });
});
