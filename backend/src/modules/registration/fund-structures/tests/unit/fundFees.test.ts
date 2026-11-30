import { describe, expect, it } from 'vitest';

import { documentState, groupOfDocumentType } from '../../utils/fundDocuments';
import {
  checkFee,
  checkNoOpenTwin,
  checkTypeName,
  describeSchedule,
  fichaFeeField,
  slugOf,
  type FeeDraft,
} from '../../utils/fundFees';

describe('fichaFeeField', () => {
  it('a taxa normal do fundo tem campo na ficha; a de classe e os outros tipos, não', () => {
    expect(fichaFeeField('gestao', null)).toBe('managementFee');
    expect(fichaFeeField('administracao', null)).toBe('administrationFee');
    expect(fichaFeeField('custodia', null)).toBe('custodyFee');
    expect(fichaFeeField('gestao', 'classe-1')).toBeNull();
    expect(fichaFeeField('performance', null)).toBeNull();
    expect(fichaFeeField('taxa_de_exito', null)).toBeNull();
  });
});

const draft = (over: Partial<FeeDraft> = {}): FeeDraft => ({
  rate: 1,
  base: 'patrimonial',
  minMonthly: null,
  steps: [],
  validFrom: '2026-11-27',
  ...over,
});

describe('tipos de taxa', () => {
  it('o código nasce do nome, sem acento nem símbolo', () => {
    expect(slugOf('Taxa de Consultoria Jurídica')).toBe('taxa_de_consultoria_juridica');
    expect(slugOf('  Êxito (sucesso) ')).toBe('exito_sucesso');
  });

  it('o nome do tipo novo tem de 2 a 60 caracteres e letras ou números', () => {
    expect(checkTypeName('  Taxa   de   êxito ')).toEqual({
      ok: true,
      name: 'Taxa de êxito',
      code: 'taxa_de_exito',
    });
    expect(checkTypeName('a')).toMatchObject({ ok: false, code: 'NOME_OBRIGATORIO' });
    expect(checkTypeName('x'.repeat(61))).toMatchObject({ ok: false, code: 'NOME_LONGO' });
    expect(checkTypeName('???')).toMatchObject({ ok: false, code: 'NOME_INVALIDO' });
  });
});

describe('regras da taxa', () => {
  it('aceita a taxa ao ano, o mínimo mensal, ou os dois', () => {
    expect(checkFee(draft())).toEqual({ ok: true });
    expect(checkFee(draft({ rate: null, minMonthly: 20000 }))).toEqual({ ok: true });
    expect(checkFee(draft({ rate: 0.5, minMonthly: 20000 }))).toEqual({ ok: true });
  });

  it('pede a taxa ou o mínimo', () => {
    expect(checkFee(draft({ rate: null }))).toMatchObject({ ok: false, code: 'TAXA_SEM_VALOR' });
  });

  it('a base é a cota patrimonial ou a mercado', () => {
    expect(checkFee(draft({ base: 'mercado' }))).toEqual({ ok: true });
    expect(checkFee(draft({ base: 'contabil' }))).toMatchObject({
      ok: false,
      code: 'BASE_INVALIDA',
    });
  });

  it('a taxa fica entre 0 e 100, e o mínimo não é negativo', () => {
    expect(checkFee(draft({ rate: 100.5 }))).toMatchObject({
      ok: false,
      code: 'TAXA_FORA_DO_INTERVALO',
    });
    expect(checkFee(draft({ rate: -1 }))).toMatchObject({
      ok: false,
      code: 'TAXA_FORA_DO_INTERVALO',
    });
    expect(checkFee(draft({ minMonthly: -5 }))).toMatchObject({
      ok: false,
      code: 'MINIMO_NEGATIVO',
    });
  });

  it('cada degrau da condição inicial pede o mês final e a taxa ou o mínimo', () => {
    const step = (upToMonth: number, rate: number | null, minMonthly: number | null = null) => ({
      upToMonth,
      rate,
      minMonthly,
    });
    expect(checkFee(draft({ steps: [step(6, 0.5)] }))).toEqual({ ok: true });
    expect(checkFee(draft({ steps: [step(6, null, 10000)] }))).toEqual({ ok: true });
    expect(checkFee(draft({ steps: [step(6, null)] }))).toMatchObject({
      ok: false,
      code: 'DEGRAU_SEM_VALOR',
    });
    expect(checkFee(draft({ steps: [step(0, 0.5)] }))).toMatchObject({
      ok: false,
      code: 'DEGRAU_PRAZO_INVALIDO',
    });
    expect(checkFee(draft({ steps: [step(121, 0.5)] }))).toMatchObject({
      ok: false,
      code: 'DEGRAU_PRAZO_INVALIDO',
    });
    expect(checkFee(draft({ steps: [step(6.5, 0.5)] }))).toMatchObject({
      ok: false,
      code: 'DEGRAU_PRAZO_INVALIDO',
    });
  });

  it('aceita vários degraus (até o mês 6, até o mês 12) em qualquer ordem, sem repetir o mês', () => {
    const steps = [
      { upToMonth: 12, rate: 1, minMonthly: null },
      { upToMonth: 6, rate: 0.5, minMonthly: null },
    ];
    expect(checkFee(draft({ steps }))).toEqual({ ok: true });
    expect(
      checkFee(draft({ steps: [...steps, { upToMonth: 6, rate: 0.7, minMonthly: null }] })),
    ).toMatchObject({
      ok: false,
      code: 'DEGRAU_REPETIDO',
    });
  });

  it('a taxa de um degrau também fica entre 0 e 100, e o mínimo não é negativo', () => {
    expect(
      checkFee(draft({ steps: [{ upToMonth: 6, rate: 101, minMonthly: null }] })),
    ).toMatchObject({ ok: false, code: 'TAXA_FORA_DO_INTERVALO' });
    expect(
      checkFee(draft({ steps: [{ upToMonth: 6, rate: null, minMonthly: -1 }] })),
    ).toMatchObject({ ok: false, code: 'MINIMO_NEGATIVO' });
  });

  it('são no máximo 10 degraus', () => {
    const many = Array.from({ length: 11 }, (_, i) => ({
      upToMonth: i + 1,
      rate: 0.5,
      minMonthly: null,
    }));
    expect(checkFee(draft({ steps: many }))).toMatchObject({ ok: false, code: 'DEGRAUS_DEMAIS' });
    expect(checkFee(draft({ steps: many.slice(0, 10) }))).toEqual({ ok: true });
  });

  it('uma taxa vigente por tipo e escopo (fundo ou classe)', () => {
    const open = [{ typeId: 't1', classId: null }];
    expect(checkNoOpenTwin('t1', null, open)).toMatchObject({ ok: false, code: 'TAXA_JA_VIGENTE' });
    expect(checkNoOpenTwin('t2', null, open)).toEqual({ ok: true });
    expect(checkNoOpenTwin('t1', 'c1', open)).toEqual({ ok: true });
    expect(checkNoOpenTwin('t1', 'c1', [{ typeId: 't1', classId: 'c1' }])).toMatchObject({
      ok: false,
    });
  });

  it('descreve o cronograma em uma frase', () => {
    expect(describeSchedule({ rate: 1, minMonthly: null, steps: [] })).toBe('1% a.a.');
    expect(
      describeSchedule({
        rate: 1,
        minMonthly: 20000,
        steps: [{ upToMonth: 6, rate: 0.5, minMonthly: null }],
      }),
    ).toBe('0,5% a.a. até o mês 6; depois 1% a.a., mínimo R$ 20.000,00/mês');
  });

  it('descreve os degraus do mais cedo ao mais tarde, e depois a regra normal', () => {
    expect(
      describeSchedule({
        rate: 2,
        minMonthly: null,
        steps: [
          { upToMonth: 12, rate: 1, minMonthly: 15000 },
          { upToMonth: 6, rate: 0.5, minMonthly: null },
        ],
      }),
    ).toBe('0,5% a.a. até o mês 6; 1% a.a., mínimo R$ 15.000,00/mês até o mês 12; depois 2% a.a.');
  });
});

describe('documentos do fundo', () => {
  it('o grupo sai do tipo', () => {
    expect(groupOfDocumentType('ata_assembleia')).toBe('comunicado');
    expect(groupOfDocumentType('regulamento')).toBe('gestao');
    expect(groupOfDocumentType('contrato_gestao')).toBe('gestao');
  });

  it('separa vencido, a vencer em 30 dias, vigente e sem validade', () => {
    const today = '2026-11-27';
    expect(documentState(null, today)).toBe('sem_validade');
    expect(documentState('2026-11-26', today)).toBe('vencido');
    expect(documentState('2026-12-27', today)).toBe('a_vencer');
    expect(documentState('2026-12-28', today)).toBe('vigente');
  });
});
