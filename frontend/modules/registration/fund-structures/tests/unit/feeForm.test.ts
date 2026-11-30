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
      condicoes_iniciais: [],
    });
  });

  it('o mínimo mensal aceita a pontuação brasileira e a decimal com ponto', () => {
    const br = feeFormSchema.parse(form({ taxa: '', minimo_mensal: '20.000,50' }));
    expect(br.minimo_mensal).toBe('20000.50');
    const dot = feeFormSchema.parse(form({ taxa: '', minimo_mensal: '20000.5' }));
    expect(dot.minimo_mensal).toBe('20000.5');
    expect(toFeePayload(br).minimo_mensal).toBe(20000.5);
  });

  const step = (ate_mes: string, taxa = '', minimo_mensal = '') => ({
    ate_mes,
    taxa,
    minimo_mensal,
  });

  it('a condição dos primeiros meses: 0,5% até o mês 6', () => {
    const parsed = feeFormSchema.parse(
      form({
        taxa: '1',
        condicoes: [step('6', '0,5')],
        classe_id: 'c1',
        desde: '2026-01-01',
      })
    );
    expect(toFeePayload(parsed)).toMatchObject({
      classe_id: 'c1',
      desde: '2026-01-01',
      taxa: 1,
      condicoes_iniciais: [{ ate_mes: 6, taxa: 0.5, minimo_mensal: null }],
    });
  });

  it('vários degraus: até o mês 6, até o mês 12, depois a regra normal', () => {
    const parsed = feeFormSchema.parse(
      form({ taxa: '2', condicoes: [step('6', '0,5'), step('12', '1', '15.000,00')] })
    );
    expect(toFeePayload(parsed).condicoes_iniciais).toEqual([
      { ate_mes: 6, taxa: 0.5, minimo_mensal: null },
      { ate_mes: 12, taxa: 1, minimo_mensal: 15000 },
    ]);
  });

  it('a linha de degrau em branco é ignorada', () => {
    const parsed = feeFormSchema.parse(form({ condicoes: [step(''), step('6', '0,5'), step('')] }));
    expect(toFeePayload(parsed).condicoes_iniciais).toEqual([
      { ate_mes: 6, taxa: 0.5, minimo_mensal: null },
    ]);
  });

  it('pede a taxa ou o mínimo, o tipo, e o mês e o valor de cada degrau', () => {
    expect(feeFormSchema.safeParse(form({ taxa: '' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ tipo_id: '' })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ condicoes: [step('', '0,5')] })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ condicoes: [step('6')] })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ condicoes: [step('6', '0,5')] })).success).toBe(true);
    expect(feeFormSchema.safeParse(form({ condicoes: [step('6', '', '10000')] })).success).toBe(
      true
    );
  });

  it('recusa mês repetido, fora de 1 a 120 ou com letra, mais de 10 degraus e taxa fora de 0 a 100', () => {
    const repeated = feeFormSchema.safeParse(
      form({ condicoes: [step('6', '0,5'), step('6', '1')] })
    );
    expect(repeated.success).toBe(false);
    expect(repeated.error?.issues[0]?.message).toBe('Há dois degraus até o mês 6');
    for (const month of ['0', '121', '6m']) {
      expect(feeFormSchema.safeParse(form({ condicoes: [step(month, '1')] })).success).toBe(false);
    }
    const many = Array.from({ length: 11 }, (_, i) => step(String(i + 1), '1'));
    expect(feeFormSchema.safeParse(form({ condicoes: many })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ condicoes: many.slice(0, 10) })).success).toBe(true);
    expect(feeFormSchema.safeParse(form({ condicoes: [step('6', '101')] })).success).toBe(false);
    expect(feeFormSchema.safeParse(form({ taxa: '120' })).success).toBe(false);
    expect(feeFormSchema.safeParse({ ...form(), base: 'contabil' }).success).toBe(false);
  });
});
