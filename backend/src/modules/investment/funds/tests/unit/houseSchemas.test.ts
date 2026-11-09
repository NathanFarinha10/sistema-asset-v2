import { describe, expect, it } from 'vitest';

import { managerFilterSchema } from '../../schemas/fundOverviewSchemas';

describe('filtro de gestora do Big Numbers', () => {
  it("aceita CNPJ, 'não informada' ou nada, e recusa o resto", () => {
    expect(managerFilterSchema.parse(undefined)).toBeUndefined();
    expect(managerFilterSchema.parse('45036300000169')).toBe('45036300000169');
    expect(managerFilterSchema.parse('nao_informada')).toBe('nao_informada');
    expect(managerFilterSchema.safeParse('45.036.300/0001-69').success).toBe(false);
  });
});
