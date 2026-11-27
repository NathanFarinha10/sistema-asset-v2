import { describe, expect, it } from 'vitest';

import { feeFormSchema, type FeeForm } from '../../schemas/fundExtras.schemas';
import { EMPTY_FEE_FORM, feesOnlyInSheet, toFeePayload } from '../../utils/feeForm';

describe('taxas que só a ficha tem', () => {
  const sheet = { gestao: 1.5, administracao: 0.2, custodia: null };

  it('sem cronograma, aparecem as taxas da ficha que têm valor', () => {
    expect(feesOnlyInSheet(sheet, [])).toEqual([
      ['Gestão', '1,50% a.a.'],
      ['Administração', '0,20% a.a.'],
    ]);
  });

  it('a taxa do mesmo tipo já vigente no cronograma, do fundo todo, não se repete', () => {
    const current = [{ tipo: { codigo: 'gestao' }, classe: null }];
    expect(feesOnlyInSheet(sheet, current)).toEqual([['Administração', '0,20% a.a.']]);
  });

  it('a taxa de uma classe não cobre a do fundo', () => {
    const current = [{ tipo: { codigo: 'gestao' }, classe: { id: 'c1' } }];
    expect(feesOnlyInSheet(sheet, current).map(([name]) => name)).toEqual([
      'Gestão',
      'Administração',
    ]);
  });
});

const form = (over: Partial<FeeForm> = {}): FeeForm => ({
  ...EMPTY_FEE_FORM,
  tipo_id: 't1',
  taxa: '1',
  ...over,
});

describe('formulário da taxa', () => {
  it('manda a taxa ao ano, a base e o que foi preenchido', () => {
    const parsed = feeFormSchema.parse(form({ base: 'mercado', taxa: '1,5' }));
    expect(toFeePayload(parsed)).toEqual({
      tipo_id: 't1',
      base: 'mercado',
      taxa: 1.5,
      minimo_mensal: null,
      inicial_meses: null,
      inicial_taxa: null,
      inicial_minimo_mensal: null,
    });
  });

  it('o mínimo mensal aceita a pontuação brasileira e a decimal com ponto', () => {
    const br = feeFormSchema.parse(form({ taxa: '', minimo_mensal: '20.000,50' }));
    expect(br.minimo_mensal).toBe('20000.50');
    const dot = feeFormSchema.parse(form({ taxa: '', minimo_mensal: '20000.5' }));
    expect(dot.minimo_mensal).toBe('20000.5');
    expect(toFeePayload(br).minimo_mensal).toBe(20000.5);
  });

  it('a condição dos primeiros meses: 0,5% nos primeiros 6 meses', () => {
    const parsed = feeFormSchema.parse(
      form({
        taxa: '1',
        inicial_meses: '6',
        inicial_taxa: '0,5',
        classe_id: 'c1',
        desde: '2026-01-01',
      })
    );
    expect(toFeePayload(parsed)).toMatchObject({
      classe_id: 'c1',
      desde: '2026-01-01',
      taxa: 1,
      inicial_meses: 6,
      inicial_taxa: 0.5,
    });
  });

  it('pede a taxa ou o mínimo, o tipo, e a duração da condição inicial', () => {
    expect(feeFormSchema.safeParse(form({ taxa: '' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ tipo_id: '' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ inicial_taxa: '0,5' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ inicial_meses: '6' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ inicial_meses: '6', inicial_taxa: '0,5' })).success).toBe(
      true
    );
  });

  it('recusa taxa fora de 0 a 100, mês com letra e base desconhecida', () => {
    expect(feeFormSchema.safeParse(form({ taxa: '120' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ inicial_meses: '6m', inicial_taxa: '1' })).success).toBe(
      false
    );
    expect(feeFormSchema.safeParse({ ...form(), base: 'contabil' }).success).toBe(false);
  });
});
