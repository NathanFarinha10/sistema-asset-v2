import { describe, expect, it } from 'vitest';

import { assetExposureQuerySchema, MAX_EXPOSURE_FUNDS } from '../../schemas/assetSchemas';

const A = '3f8d2c1e-6a4b-4f7e-9c21-0b5d8a7e1f34';
const B = '9b1e7d55-2c40-4a8f-8e63-71d4c2a90b18';

describe('assetExposureQuerySchema', () => {
  it('sem filtro de fundos, vale a casa inteira', () => {
    const query = assetExposureQuerySchema.parse({ data: '2026-12-09' });
    expect(query.fundos).toBeUndefined();
  });

  it('aceita ids de fundo separados por vírgula, sem repetidos nem vazios', () => {
    const query = assetExposureQuerySchema.parse({ fundos: ` ${A}, ${B},${A},` });
    expect(query.fundos).toEqual([A, B]);
  });

  it('recusa id que não é de fundo', () => {
    expect(assetExposureQuerySchema.safeParse({ fundos: `${A},abc` }).success).toBe(false);
  });

  it('recusa mais fundos do que o limite', () => {
    const ids = Array.from(
      { length: MAX_EXPOSURE_FUNDS + 1 },
      (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    );
    expect(assetExposureQuerySchema.safeParse({ fundos: ids.join(',') }).success).toBe(false);
  });
});
