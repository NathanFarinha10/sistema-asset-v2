import { describe, expect, it } from 'vitest';

import { applyIssuerEdit, EMPTY_ISSUER } from '../../utils/issuerEdit';

const AT = new Date('2026-11-10T12:00:00.000Z');
const by = { author: 'u-ana', at: AT };

describe('editar emissor', () => {
  it('dar o nome a quem só tinha CNPJ marca a fonte e avisa que a pendência fecha', () => {
    const r = applyIssuerEdit(EMPTY_ISSUER, {}, { name: 'Securitizadora X' }, by);
    expect(r).toMatchObject({ ok: true, changed: ['nome'], named: true });
    if (!r.ok) return;
    expect(r.fields).toMatchObject({ name: 'Securitizadora X', nameSource: 'manual' });
    expect(r.fieldSources.name).toEqual({ fonte: 'manual', autor: 'u-ana', em: AT.toISOString() });
  });

  it('mover para um grupo só muda o grupo; o nome mantém a fonte', () => {
    const named = { ...EMPTY_ISSUER, name: 'Banco Y', nameSource: 'cadastro de fundos' };
    const sources = { name: { fonte: 'cadastro de fundos', autor: null, em: '2026-11-04' } };
    const r = applyIssuerEdit(named, sources, { groupId: 'g-1' }, by);
    expect(r).toMatchObject({ ok: true, changed: ['grupo_id'], named: false });
    if (!r.ok) return;
    expect(r.fields.nameSource).toBe('cadastro de fundos');
    expect(r.fieldSources.name).toEqual(sources.name);
  });

  it('o rating pede a agência e a data', () => {
    expect(applyIssuerEdit(EMPTY_ISSUER, {}, { publicRating: 'brAA+' }, by)).toMatchObject({
      ok: false,
      code: 'RATING_INCOMPLETO',
    });
    expect(
      applyIssuerEdit(
        EMPTY_ISSUER,
        {},
        { publicRating: 'brAA+', ratingAgency: 'Fitch', ratingDate: '2026-08-01' },
        by,
      ),
    ).toMatchObject({ ok: true, changed: ['rating_publico', 'rating_agencia', 'rating_data'] });
  });

  it('limpar a nota limpa a agência e a data junto', () => {
    const rated = {
      ...EMPTY_ISSUER,
      publicRating: 'brAA+',
      ratingAgency: 'Fitch',
      ratingDate: '2026-08-01',
    };
    const r = applyIssuerEdit(rated, {}, { publicRating: null }, by);
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    expect(r.fields).toMatchObject({ publicRating: null, ratingAgency: null, ratingDate: null });
    expect(r.changed).toEqual(['rating_publico', 'rating_agencia', 'rating_data']);
  });

  it('quem tem nome não volta a ficar sem nome; o mesmo valor não é mudança', () => {
    const named = { ...EMPTY_ISSUER, name: 'Banco Y' };
    expect(applyIssuerEdit(named, {}, { name: null }, by)).toMatchObject({
      ok: false,
      code: 'NOME_OBRIGATORIO',
    });
    expect(applyIssuerEdit(named, {}, { name: 'Banco Y', groupId: null }, by)).toMatchObject({
      ok: true,
      changed: [],
    });
  });
});
