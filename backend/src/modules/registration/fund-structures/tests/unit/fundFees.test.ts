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
  initialMonths: null,
  initialRate: null,
  initialMinMonthly: null,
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

  it('a condição dos primeiros meses pede a duração e a taxa ou o mínimo', () => {
    expect(checkFee(draft({ initialMonths: 6, initialRate: 0.5 }))).toEqual({ ok: true });
    expect(checkFee(draft({ initialMonths: 6, initialMinMonthly: 10000 }))).toEqual({ ok: true });
    expect(checkFee(draft({ initialRate: 0.5 }))).toMatchObject({
      ok: false,
      code: 'INICIAL_SEM_PRAZO',
    });
    expect(checkFee(draft({ initialMonths: 6 }))).toMatchObject({
      ok: false,
      code: 'INICIAL_SEM_VALOR',
    });
    expect(checkFee(draft({ initialMonths: 0, initialRate: 0.5 }))).toMatchObject({
      ok: false,
      code: 'INICIAL_PRAZO_INVALIDO',
    });
    expect(checkFee(draft({ initialMonths: 121, initialRate: 0.5 }))).toMatchObject({
      ok: false,
      code: 'INICIAL_PRAZO_INVALIDO',
    });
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
    expect(
      describeSchedule({
        rate: 1,
        minMonthly: null,
        initialMonths: null,
        initialRate: null,
        initialMinMonthly: null,
      }),
    ).toBe('1% a.a.');
    expect(
      describeSchedule({
        rate: 1,
        minMonthly: 20000,
        initialMonths: 6,
        initialRate: 0.5,
        initialMinMonthly: null,
      }),
    ).toBe('0,5% a.a. nos primeiros 6 meses; depois 1% a.a., mínimo R$ 20.000,00/mês');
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
