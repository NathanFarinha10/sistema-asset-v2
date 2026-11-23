import { describe, expect, it } from 'vitest';

import { parseUrlContext, todayIso, toSearchParams, withContext } from '@/shared/lib/urlContext';

describe('contexto na URL', () => {
  it('lê data e fluxo, e ignora ?conhecido= (sem visão retroativa)', () => {
    const params = new URLSearchParams('data=2026-09-30&conhecido=2026-10-05&fluxo=nova-boleta');
    expect(parseUrlContext(params)).toEqual({
      referenceDate: '2026-09-30',
      knownAt: null,
      flow: 'nova-boleta',
    });
  });

  it('ignora valor inválido em vez de quebrar a tela', () => {
    const params = new URLSearchParams('data=30/09/2026&fluxo=qualquer');
    expect(parseUrlContext(params)).toEqual({
      referenceDate: null,
      knownAt: null,
      flow: null,
    });
  });

  it('não tem mais filtro por mesa: ?mesa= é ignorado', () => {
    expect(parseUrlContext(new URLSearchParams('mesa=credito'))).toEqual({
      referenceDate: null,
      knownAt: null,
      flow: null,
    });
  });

  it('omite da query o que está no padrão', () => {
    expect(toSearchParams({ referenceDate: '2026-09-30' }).toString()).toBe('data=2026-09-30');
  });

  it('leva a data para outro endereço, mas não o fluxo', () => {
    const context = {
      referenceDate: '2026-09-30',
      knownAt: null,
      flow: 'nova-boleta',
    };
    expect(withContext('/operacao/fundos', context)).toBe('/operacao/fundos?data=2026-09-30');
    expect(withContext('/inicio', { referenceDate: null, knownAt: null, flow: null })).toBe(
      '/inicio'
    );
  });
  it('hoje é calculado no fuso de São Paulo', () => {
    // 02:00 UTC de 04/11 ainda é 03/11 em São Paulo.
    expect(todayIso(new Date('2026-11-04T02:00:00Z'))).toBe('2026-11-03');
  });
});
