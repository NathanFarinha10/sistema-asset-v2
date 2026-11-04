import { describe, expect, it } from 'vitest';

import {
  isCetipCode,
  isGenericRepoLabel,
  isSuspiciousPrivateCreditIsin,
  isTicker,
  publicBondFromLabel,
  publicBondName,
  realIsin,
  selicTypeName,
} from '../../utils/identifiers';

describe('identificadores de preenchimento não identificam', () => {
  it('ISIN BR0000000000, só zeros ou vazio (89% do crédito no XML)', () => {
    expect(realIsin('BR0000000000')).toBeNull();
    expect(realIsin('000000000000')).toBeNull();
    expect(realIsin('')).toBeNull();
    expect(realIsin(null)).toBeNull();
  });

  it('o "ISIN" do caixa é o banco', () => {
    expect(realIsin('BRBPAC')).toBeNull();
    expect(realIsin('BRISIN')).toBeNull();
  });

  it('ISIN real passa, normalizado', () => {
    expect(realIsin(' brimwlcricw3 ')).toBe('BRIMWLCRICW3');
    expect(realIsin('BRSTNCLF1RG5')).toBe('BRSTNCLF1RG5');
  });

  it('o código SELIC do título público é só o tipo', () => {
    expect(selicTypeName('210100')).toBe('LFT');
    expect(selicTypeName('100000')).toBe('LTN');
    expect(selicTypeName('760199')).toBe('NTN-B');
    expect(selicTypeName('950199')).toBe('NTN-F');
    expect(selicTypeName('22G0893940')).toBeNull();
  });
});

describe('formas de código', () => {
  it('código CETIP e ticker', () => {
    expect(isCetipCode('22G0893940')).toBe(true);
    expect(isCetipCode('09H00003977-')).toBe(true);
    expect(isCetipCode('HIGH FII SR')).toBe(false);
    expect(isTicker('HGAG11')).toBe(true);
    expect(isTicker('IFCM1')).toBe(true);
    expect(isTicker('HIGH DES IMO')).toBe(false);
  });

  it('as grafias genéricas de compromissada da memória', () => {
    for (const label of [
      'Operação Compromissada',
      'Compromissadas',
      'Operações Compromissadas',
      'OPERAÇÃO COMPROMISSADA',
    ]) {
      expect(isGenericRepoLabel(label)).toBe(true);
    }
    expect(isGenericRepoLabel('100000 (compromissada)')).toBe(false);
  });
});

describe('ISIN suspeito em título privado (Armadilha 3)', () => {
  it('o ISIN de classe da casa no CRI do FII HIGH não identifica o CRI', () => {
    expect(isSuspiciousPrivateCreditIsin('BR0E33CTF018', new Set(['BR0E33CTF018']))).toBe(true);
  });
  it('qualquer ISIN de cota (CTF) em título privado é suspeito', () => {
    expect(isSuspiciousPrivateCreditIsin('BRXPTOCTF001', new Set())).toBe(true);
    expect(isSuspiciousPrivateCreditIsin('BRIMWLCRICW3', new Set())).toBe(false);
  });
});

describe('título público', () => {
  it('"LFT REF 01/09/2026" é a LFT que vence em 01/09/2026', () => {
    expect(publicBondFromLabel('LFT REF 01/09/2026')).toEqual({
      selicCode: '210100',
      maturity: '2026-09-01',
    });
    expect(publicBondFromLabel('NTNB 15/08/2030')).toEqual({
      selicCode: '760199',
      maturity: '2030-08-15',
    });
    expect(publicBondFromLabel('Operação Compromissada')).toBeNull();
  });

  it('o nome é gerado do tipo e do vencimento, ou do ISIN sem vencimento', () => {
    expect(publicBondName('LFT', '2026-09-01', null)).toBe('LFT 01/09/2026');
    expect(publicBondName('LTN', null, 'BRSTNCLTN8L4')).toBe('LTN (BRSTNCLTN8L4)');
  });
});
