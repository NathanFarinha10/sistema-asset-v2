import { describe, expect, it } from 'vitest';

import {
  applyPersonEdit,
  checkDocument,
  checkRole,
  EMPTY_PERSON,
  kycState,
  maskAccount,
  matchesSearch,
  personIssues,
} from '../../utils/personRules';

const by = { author: 'u1', at: new Date('2026-11-11T15:00:00Z'), today: '2026-11-11' };

describe('checkDocument', () => {
  it('CPF para PF e CNPJ para PJ; sem documento passa (vira pendência)', () => {
    expect(checkDocument('pf', '52998224725')).toEqual({ ok: true });
    expect(checkDocument('pf', '11222333000181')).toMatchObject({ code: 'CPF_INVALIDO' });
    expect(checkDocument('pj', '11222333000181')).toEqual({ ok: true });
    expect(checkDocument('pj', '52998224725')).toMatchObject({ code: 'CNPJ_INVALIDO' });
    expect(checkDocument('pf', null)).toEqual({ ok: true });
  });
});

describe('applyPersonEdit', () => {
  it('cria com o nome e marca a fonte só do que mudou', () => {
    const edit = applyPersonEdit(EMPTY_PERSON, {}, { name: 'Maria Souza' }, by);
    expect(edit).toMatchObject({ ok: true, changed: ['nome'] });
    if (edit.ok) {
      expect(Object.keys(edit.fieldSources)).toEqual(['name']);
      expect(edit.fieldSources.name).toMatchObject({ fonte: 'manual', autor: 'u1' });
    }
  });

  it('recusa pessoa sem nome', () => {
    expect(applyPersonEdit(EMPTY_PERSON, {}, { email: 'a@b.com' }, by)).toMatchObject({
      code: 'NOME_OBRIGATORIO',
    });
  });

  it('KYC aprovado pede data e risco, e a validade não vem antes da data', () => {
    const base = { ...EMPTY_PERSON, name: 'Maria Souza' };
    expect(applyPersonEdit(base, {}, { kycStatus: 'aprovado' }, by)).toMatchObject({
      code: 'KYC_SEM_DATA',
    });
    expect(
      applyPersonEdit(base, {}, { kycStatus: 'aprovado', kycDate: '2026-11-01' }, by),
    ).toMatchObject({ code: 'KYC_SEM_RISCO' });
    expect(
      applyPersonEdit(
        base,
        {},
        {
          kycStatus: 'aprovado',
          kycDate: '2026-11-01',
          riskLevel: 'baixo',
          kycValidUntil: '2026-10-01',
        },
        by,
      ),
    ).toMatchObject({ code: 'VALIDADE_INVALIDA' });
  });

  it('voltar o KYC para "não iniciado" limpa a data e a validade', () => {
    const approved = {
      ...EMPTY_PERSON,
      name: 'Maria Souza',
      kycStatus: 'aprovado' as const,
      kycDate: '2026-01-10',
      kycValidUntil: '2027-01-10',
      riskLevel: 'baixo' as const,
    };
    const edit = applyPersonEdit(approved, {}, { kycStatus: 'nao_iniciado' }, by);
    expect(edit.ok && edit.fields).toMatchObject({ kycDate: null, kycValidUntil: null });
    expect(edit.ok && edit.changed).toEqual(['kyc_situacao', 'kyc_data', 'kyc_validade']);
  });
});

describe('kycState e personIssues', () => {
  const approved = {
    ...EMPTY_PERSON,
    name: 'X',
    kycStatus: 'aprovado' as const,
    kycDate: '2025-01-10',
    kycValidUntil: '2026-01-10',
    riskLevel: 'baixo' as const,
  };

  it('o aprovado com a validade passada está vencido', () => {
    expect(kycState(approved, '2026-11-11')).toBe('vencido');
    expect(kycState(approved, '2026-01-10')).toBe('aprovado');
  });

  it('o contato não pede KYC; o cotista pede', () => {
    const person = { document: '52998224725', fields: { ...EMPTY_PERSON, name: 'X' } };
    expect(personIssues({ ...person, openRoles: ['contato'] }, '2026-11-11')).toEqual([]);
    expect(personIssues({ ...person, openRoles: ['cotista'] }, '2026-11-11')).toEqual([
      'kyc_pendente',
    ]);
    expect(
      personIssues({ document: null, fields: approved, openRoles: ['cotista'] }, '2026-11-11'),
    ).toEqual(['sem_documento', 'kyc_vencido']);
    expect(personIssues({ ...person, openRoles: [] }, '2026-11-11')).toEqual(['sem_papel']);
  });
});

describe('checkRole', () => {
  const draft = {
    role: 'cotista' as const,
    fundId: 'f1',
    relatedPersonId: null,
    validFrom: '2026-11-01',
  };

  it('aceita o papel novo e recusa o repetido', () => {
    expect(checkRole('p1', draft, [], '2026-11-11')).toEqual({ ok: true });
    expect(
      checkRole(
        'p1',
        draft,
        [{ role: 'cotista', fundId: 'f1', relatedPersonId: null }],
        '2026-11-11',
      ),
    ).toMatchObject({ code: 'PAPEL_JA_EXISTE' });
    // O mesmo papel em outro fundo é outro papel.
    expect(
      checkRole(
        'p1',
        draft,
        [{ role: 'cotista', fundId: 'f2', relatedPersonId: null }],
        '2026-11-11',
      ),
    ).toEqual({ ok: true });
  });

  it('contato é de outra pessoa; os outros papéis não apontam para ninguém', () => {
    const contact = { ...draft, role: 'contato' as const, fundId: null };
    expect(checkRole('p1', contact, [], '2026-11-11')).toMatchObject({ code: 'CONTATO_SEM_DONO' });
    expect(checkRole('p1', { ...contact, relatedPersonId: 'p1' }, [], '2026-11-11')).toMatchObject({
      code: 'CONTATO_DE_SI',
    });
    expect(checkRole('p1', { ...contact, relatedPersonId: 'p2' }, [], '2026-11-11')).toEqual({
      ok: true,
    });
    expect(checkRole('p1', { ...draft, relatedPersonId: 'p2' }, [], '2026-11-11')).toMatchObject({
      code: 'RELACAO_SO_NO_CONTATO',
    });
  });

  it('recusa começo no futuro', () => {
    expect(checkRole('p1', { ...draft, validFrom: '2026-12-01' }, [], '2026-11-11')).toMatchObject({
      code: 'VIGENCIA_FUTURA',
    });
  });

  it('o cotista é pessoa × classe: a mesma pessoa em duas classes do fundo são dois papéis', () => {
    const inClass = { ...draft, classId: 'c1' };
    expect(
      checkRole(
        'p1',
        inClass,
        [{ role: 'cotista', fundId: 'f1', relatedPersonId: null, classId: 'c2' }],
        '2026-11-11',
      ),
    ).toEqual({ ok: true });
    expect(
      checkRole(
        'p1',
        inClass,
        [{ role: 'cotista', fundId: 'f1', relatedPersonId: null, classId: 'c1' }],
        '2026-11-11',
      ),
    ).toMatchObject({ code: 'PAPEL_JA_EXISTE' });
  });

  it('classe, distribuidor, conta, perfil e suitability são só do cotista', () => {
    const debtor = { ...draft, role: 'devedor' as const, investorProfile: 'qualificado' as const };
    expect(checkRole('p1', debtor, [], '2026-11-11')).toMatchObject({
      code: 'CAMPOS_SO_DO_COTISTA',
    });
    expect(
      checkRole('p1', { ...draft, fundId: null, classId: 'c1' }, [], '2026-11-11'),
    ).toMatchObject({ code: 'CLASSE_SEM_FUNDO' });
    expect(checkRole('p1', { ...draft, distributorId: 'p1' }, [], '2026-11-11')).toMatchObject({
      code: 'DISTRIBUIDOR_DE_SI',
    });
    expect(checkRole('p1', { ...draft, accountRef: '***294' }, [], '2026-11-11')).toMatchObject({
      code: 'CONTA_SEM_DISTRIBUIDOR',
    });
    expect(
      checkRole('p1', { ...draft, suitabilityDate: '2026-11-01' }, [], '2026-11-11'),
    ).toMatchObject({ code: 'DATA_SEM_SUITABILITY' });
    expect(
      checkRole(
        'p1',
        { ...draft, suitability: 'moderado', suitabilityDate: '2026-12-01' },
        [],
        '2026-11-11',
      ),
    ).toMatchObject({ code: 'SUITABILITY_FUTURO' });
  });
});

describe('maskAccount', () => {
  it('guarda a conta só com os 3 últimos caracteres à vista', () => {
    expect(maskAccount('14917294')).toBe('*****294');
    expect(maskAccount(' 12 345 ')).toBe('**345');
    expect(maskAccount('94')).toBe('94');
    expect(maskAccount('')).toBeNull();
    expect(maskAccount(null)).toBeNull();
  });
});

describe('matchesSearch', () => {
  const person = {
    document: '52998224725',
    fields: { name: 'João Conceição', tradeName: null },
  };

  it('casa pelo nome sem acento nem caixa e pelo documento', () => {
    expect(matchesSearch(person, 'conceicao')).toBe(true);
    expect(matchesSearch(person, '529.982')).toBe(true);
    expect(matchesSearch(person, 'maria')).toBe(false);
    expect(matchesSearch(person, '')).toBe(true);
  });
});
