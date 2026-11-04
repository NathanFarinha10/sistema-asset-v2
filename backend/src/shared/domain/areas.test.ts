import { describe, expect, it } from 'vitest';

import { areaLabel, isValidArea, WORK_AREAS } from './areas';

describe('áreas de trabalho', () => {
  it('reconhece só os slugs do catálogo', () => {
    expect(isValidArea('backoffice')).toBe(true);
    expect(isValidArea('wealth-management')).toBe(false);
  });

  it('devolve o rótulo da área, ou o próprio slug quando não existe', () => {
    expect(areaLabel('risco-compliance')).toBe('Risco e compliance');
    expect(areaLabel('inexistente')).toBe('inexistente');
  });

  it('não repete slug', () => {
    const slugs = WORK_AREAS.map((area) => area.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
