import { describe, expect, it } from 'vitest';

import { profileResponseSchema, type InstrumentProfile } from '../../schemas/profile.schemas';
import {
  filledCount,
  formatProfileValue,
  profilePatch,
  toFormValues,
} from '../../utils/profileView';

const profile: InstrumentProfile = profileResponseSchema.parse({
  ficha: {
    categoria: 'cri',
    tem_ficha: true,
    vigente_desde: '2026-11-16',
    grupos: [
      {
        id: 'emissao',
        nome: 'Emissão',
        campos: [
          {
            chave: 'securitizadora',
            nome: 'Securitizadora',
            tipo: 'text',
            opcoes: null,
            dica: null,
          },
          { chave: 'montante_emitido', nome: 'Montante', tipo: 'money', opcoes: null, dica: null },
          {
            chave: 'classe',
            nome: 'Classe',
            tipo: 'enum',
            opcoes: [{ id: 'senior', nome: 'Sênior' }],
            dica: null,
          },
          { chave: 'regime_fiduciario', nome: 'Regime', tipo: 'boolean', opcoes: null, dica: null },
          { chave: 'taxa', nome: 'Taxa', tipo: 'percent', opcoes: null, dica: null },
        ],
      },
    ],
    valores: { securitizadora: 'True', montante_emitido: 1500000, regime_fiduciario: true },
    fontes: {},
  },
}).ficha;

const field = (key: string) => profile.grupos[0].campos.find((f) => f.chave === key)!;

describe('ficha por tipo na tela', () => {
  it('mostra cada tipo de valor do jeito de ler', () => {
    expect(formatProfileValue(field('regime_fiduciario'), true)).toBe('Sim');
    expect(formatProfileValue(field('classe'), 'senior')).toBe('Sênior');
    expect(formatProfileValue(field('taxa'), 7.25)).toBe('7,25%');
    expect(formatProfileValue(field('montante_emitido'), 1500000)).toContain('1.500.000,00');
    expect(formatProfileValue(field('securitizadora'), undefined)).toBe('—');
  });

  it('conta o preenchido do grupo', () => {
    expect(filledCount(profile.grupos[0], profile.valores)).toEqual({ filled: 3, total: 5 });
  });

  it('só o que mudou vai para a API; apagar vai como null; número em pt-BR vira número', () => {
    const form = toFormValues(profile);
    expect(form.montante_emitido).toBe('1500000');
    expect(form.regime_fiduciario).toBe(true);
    expect(form.classe).toBe('');
    const patch = profilePatch(profile, {
      ...form,
      securitizadora: '',
      taxa: '7,25',
      classe: 'senior',
    });
    expect(patch).toEqual({ securitizadora: null, taxa: 7.25, classe: 'senior' });
    expect(profilePatch(profile, form)).toEqual({});
    expect(profilePatch(profile, { ...form, montante_emitido: '2.000.000' })).toEqual({
      montante_emitido: 2000000,
    });
    expect(profilePatch(profile, { ...form, montante_emitido: '2.000.000,50' })).toEqual({
      montante_emitido: 2000000.5,
    });
  });
});
