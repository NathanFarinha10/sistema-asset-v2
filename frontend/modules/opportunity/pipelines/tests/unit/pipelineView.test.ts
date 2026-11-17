import { describe, expect, it } from 'vitest';

import {
  parseAmount,
  parsePipelineState,
  TABS_OF_AREA,
  withPipelineState,
} from '../../utils/pipelineView';

const ID = '1b978f1d-8c83-4542-8121-4d06f82492e6';

describe('abas de cada área', () => {
  it('Investment Solutions acompanha os operacionalizados; Discricionários, as metas', () => {
    expect(TABS_OF_AREA.investment_solutions.map((t) => t.id)).toEqual([
      'funil',
      'estruturacao',
      'operacionalizados',
    ]);
    expect(TABS_OF_AREA.discricionarios.map((t) => t.id)).toEqual([
      'funil',
      'estruturacao',
      'metas',
    ]);
  });
});

describe('estado do funil na URL', () => {
  it('aba de outra área ou inválida volta para o funil', () => {
    expect(
      parsePipelineState('discricionarios', new URLSearchParams('aba=operacionalizados')).tab
    ).toBe('funil');
    expect(parsePipelineState('discricionarios', new URLSearchParams('aba=metas')).tab).toBe(
      'metas'
    );
  });

  it('trocar de aba fecha o item aberto; o padrão não vai para a URL', () => {
    const opened = withPipelineState(new URLSearchParams(), { opportunityId: ID });
    expect(parsePipelineState('investment_solutions', opened).opportunityId).toBe(ID);
    expect(withPipelineState(opened, { tab: 'funil' }).toString()).toBe('');
  });
});

describe('valor digitado', () => {
  it('lê o formato brasileiro; vazio e texto inválido são nulos', () => {
    expect(parseAmount('1.500.000')).toBe(1_500_000);
    expect(parseAmount('2.000.000,50')).toBe(2_000_000.5);
    expect(parseAmount('750000')).toBe(750_000);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});
