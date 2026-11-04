import { describe, expect, it } from 'vitest';

import { emailSchema } from './email';

describe('emailSchema', () => {
  it('aceita um e-mail válido', () => {
    expect(emailSchema.parse('maria@empresa.com')).toBe('maria@empresa.com');
  });

  it('normaliza para minúsculas', () => {
    expect(emailSchema.parse('Maria@Empresa.COM')).toBe('maria@empresa.com');
  });

  it('remove espaços nas bordas', () => {
    expect(emailSchema.parse('  maria@empresa.com  ')).toBe('maria@empresa.com');
  });

  it('rejeita um e-mail sem formato válido', () => {
    expect(() => emailSchema.parse('maria')).toThrow();
    expect(() => emailSchema.parse('maria@')).toThrow();
    expect(() => emailSchema.parse('maria@empresa')).toThrow();
  });

  it('rejeita string vazia', () => {
    expect(() => emailSchema.parse('')).toThrow();
  });
});
