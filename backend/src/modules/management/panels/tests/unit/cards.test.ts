import { describe, expect, it } from 'vitest';

import { METRICS } from '@shared/domain/metrics';

import { CARD_METRICS, canEdit, canView, validateCards } from '../../utils/cards';

describe('cartões do painel', () => {
  it('todo cartão é uma métrica do catálogo', () => {
    const catalog = new Set(METRICS.map((m) => m.id));
    expect(CARD_METRICS.every((id) => catalog.has(id))).toBe(true);
  });

  it('aceita a métrica do catálogo com os parâmetros dela', () => {
    const r = validateCards([
      { metricId: 'aum_bruto', params: { gestora: '08647754000140' } },
      { metricId: 'focus_mediana', params: { indicador: 'IPCA' } },
      { metricId: 'curva_ettj', params: {} },
    ]);
    expect(r.ok).toBe(true);
  });

  it('número fora do catálogo não entra no painel', () => {
    const r = validateCards([{ metricId: 'aum_liquido', params: {} }]);
    expect(r).toEqual({
      ok: false,
      problems: ['Cartão 1: a métrica aum_liquido não está no catálogo.'],
    });
  });

  it('parâmetro inválido é recusado com a mensagem do campo', () => {
    const r = validateCards([
      { metricId: 'aum_variacao', params: { comparacao: 'semana' } },
      { metricId: 'taxa_diaria_anualizada', params: { serie: 'IPCA' } },
    ]);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems).toEqual([
        'Cartão 1: Comparação inválida.',
        'Cartão 2: Série de taxa diária inválida.',
      ]);
    }
  });
});

describe('quem vê e quem edita', () => {
  const panel = { ownerId: 'ana', visibility: 'privado', archivedAt: null };

  it('privado: só o dono vê e edita', () => {
    expect(canView(panel, 'ana')).toBe(true);
    expect(canView(panel, 'gil')).toBe(false);
    expect(canEdit(panel, 'gil')).toBe(false);
  });

  it('compartilhado: qualquer pessoa logada vê; só o dono edita', () => {
    const shared = { ...panel, visibility: 'compartilhado' };
    expect(canView(shared, 'gil')).toBe(true);
    expect(canView(shared, null)).toBe(false);
    expect(canEdit(shared, 'gil')).toBe(false);
    expect(canEdit(shared, 'ana')).toBe(true);
  });

  it('arquivado: o link deixa de abrir para os outros', () => {
    const archived = { ...panel, visibility: 'compartilhado', archivedAt: new Date() };
    expect(canView(archived, 'gil')).toBe(false);
    expect(canView(archived, 'ana')).toBe(true);
  });
});
