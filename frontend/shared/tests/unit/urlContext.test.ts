import { describe, expect, it } from 'vitest';

import { parseUrlContext, todayIso, toSearchParams, withContext } from '@/shared/lib/urlContext';

describe('contexto na URL', () => {
  it('lê data, visão bitemporal, mesa e fluxo', () => {
    const params = new URLSearchParams(
      'data=2026-09-30&conhecido=2026-10-05&mesa=credito&fluxo=nova-boleta'
    );
    expect(parseUrlContext(params)).toEqual({
      referenceDate: '2026-09-30',
      knownAt: '2026-10-05',
      desk: 'credito',
      flow: 'nova-boleta',
    });
  });

  it('ignora valor inválido em vez de quebrar a tela', () => {
    // A mesa é dado (ADR 0012): aqui só se recusa o que não tem forma de slug.
    const params = new URLSearchParams('data=30/09/2026&mesa=Mesa Nova!&fluxo=qualquer');
    expect(parseUrlContext(params)).toEqual({
      referenceDate: null,
      knownAt: null,
      desk: null,
      flow: null,
    });
  });

  it('aceita o slug de uma mesa cadastrada depois do ADR 0012', () => {
    expect(parseUrlContext(new URLSearchParams('mesa=private-equity')).desk).toBe('private-equity');
  });

  it('omite da query o que está no padrão', () => {
    expect(toSearchParams({ referenceDate: '2026-09-30', desk: null }).toString()).toBe(
      'data=2026-09-30'
    );
  });

  it('leva data e mesa para outro endereço, mas não o fluxo', () => {
    const context = {
      referenceDate: '2026-09-30',
      knownAt: null,
      desk: 'credito',
      flow: 'nova-boleta',
    };
    expect(withContext('/operacao/fundos', context)).toBe(
      '/operacao/fundos?data=2026-09-30&mesa=credito'
    );
    expect(
      withContext('/inicio', { referenceDate: null, knownAt: null, desk: null, flow: null })
    ).toBe('/inicio');
  });

  it('hoje é calculado no fuso de São Paulo', () => {
    // 02:00 UTC de 04/11 ainda é 03/11 em São Paulo.
    expect(todayIso(new Date('2026-11-04T02:00:00Z'))).toBe('2026-11-03');
  });
});
