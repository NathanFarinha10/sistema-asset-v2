import { describe, expect, it } from 'vitest';

import { areaLabel, isValidArea, legacyAreaDesk, reclassifyLegacyArea, WORK_AREAS } from './areas';

describe('áreas de trabalho', () => {
  it('são quatro, na ordem da equipe: Análise, Monitoramento, Gestão e Backoffice', () => {
    expect(WORK_AREAS.map((area) => area.slug)).toEqual([
      'analise',
      'monitoramento',
      'gestao',
      'backoffice',
    ]);
    expect(WORK_AREAS.map((area) => area.label)).toEqual([
      'Análise',
      'Monitoramento',
      'Gestão',
      'Backoffice',
    ]);
  });

  it('reconhece só os slugs do catálogo, e as mesas e o risco deixam de ser área', () => {
    expect(isValidArea('backoffice')).toBe(true);
    expect(isValidArea('monitoramento')).toBe(true);
    expect(isValidArea('wealth-management')).toBe(false);
    expect(isValidArea('mesa-credito')).toBe(false);
    expect(isValidArea('risco-compliance')).toBe(false);
    expect(isValidArea('comercial')).toBe(false);
  });

  it('devolve o rótulo da área, ou o próprio slug quando não existe', () => {
    expect(areaLabel('analise')).toBe('Análise');
    expect(areaLabel('risco-compliance')).toBe('risco-compliance');
    expect(areaLabel('inexistente')).toBe('inexistente');
  });

  it('não repete slug', () => {
    const slugs = WORK_AREAS.map((area) => area.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('áreas que deixaram de existir', () => {
  it('a área antiga de mesa vira a etiqueta da mesa', () => {
    expect(legacyAreaDesk('mesa-credito')).toBe('credito');
    expect(legacyAreaDesk('mesa-real-estate')).toBe('real-estate');
    expect(legacyAreaDesk('backoffice')).toBeNull();
    expect(legacyAreaDesk('risco-compliance')).toBeNull();
  });

  it('Risco e compliance vai para o Backoffice, e Comercial para a Gestão', () => {
    expect(reclassifyLegacyArea('risco-compliance', 'esteira')).toBe('backoffice');
    expect(reclassifyLegacyArea('comercial', 'pessoa')).toBe('gestao');
  });

  it('a mesa de crédito dá a análise da esteira (Análise) e o resto (Monitoramento)', () => {
    expect(reclassifyLegacyArea('mesa-credito', 'esteira')).toBe('analise');
    expect(reclassifyLegacyArea('mesa-credito', 'cadastro')).toBe('monitoramento');
    expect(reclassifyLegacyArea('mesa-credito', null)).toBe('monitoramento');
  });

  it('as outras mesas recebiam a ordem da esteira, agora da Gestão', () => {
    for (const slug of [
      'mesa-real-estate',
      'mesa-renda-fixa',
      'mesa-renda-variavel',
      'mesa-derivativos',
    ]) {
      expect(reclassifyLegacyArea(slug, 'esteira')).toBe('gestao');
    }
  });

  it('as quatro áreas voltam como estão, e a desconhecida vira nula', () => {
    for (const area of WORK_AREAS) expect(reclassifyLegacyArea(area.slug, null)).toBe(area.slug);
    expect(reclassifyLegacyArea('wealth-management', null)).toBeNull();
  });
});
