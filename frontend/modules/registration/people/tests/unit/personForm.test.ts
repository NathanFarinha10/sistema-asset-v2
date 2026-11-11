import { describe, expect, it } from 'vitest';

import type { PersonDetail } from '../../schemas/person.schemas';
import {
  buildCreatePayload,
  buildUpdatePatch,
  EMPTY_PERSON_FORM,
  formFromDetail,
} from '../../utils/personForm';

const person: PersonDetail = {
  id: 'p1',
  tipo: 'pf',
  documento: '***.982.247-**',
  documento_mascarado: true,
  nome: 'Ana Souza',
  nome_fantasia: null,
  email: 'ana@exemplo.com',
  telefone: null,
  observacoes: null,
  encerrada: false,
  kyc: {
    situacao: 'vencido',
    registrada: 'aprovado',
    data: '2024-01-10',
    validade: '2025-01-10',
    risco: 'baixo',
    pep: false,
  },
  pendencias: [],
  papeis: [],
  contatos: [],
  documentos: [],
  no_cadastro: null,
  vigente_desde: '2024-01-10',
  conhecido_desde: '2024-01-10T12:00:00.000Z',
  fontes_dos_campos: {},
};

describe('buildCreatePayload', () => {
  it('manda só o preenchido; KYC não iniciado não leva datas', () => {
    const payload = buildCreatePayload({
      ...EMPTY_PERSON_FORM,
      nome: '  Bia  ',
      kyc_data: '2024-01-01',
      kyc_validade: '2025-01-01',
    });
    expect(payload).toEqual({ tipo: 'pf', nome: 'Bia' });
  });

  it('leva documento, KYC aprovado, risco e PEP', () => {
    const payload = buildCreatePayload({
      ...EMPTY_PERSON_FORM,
      tipo: 'pj',
      documento: '11.222.333/0001-81',
      nome: 'Acme',
      kyc_situacao: 'aprovado',
      kyc_data: '2024-02-01',
      kyc_validade: '2025-02-01',
      risco: 'alto',
      pep: 'nao',
    });
    expect(payload).toEqual({
      tipo: 'pj',
      documento: '11.222.333/0001-81',
      nome: 'Acme',
      kyc_situacao: 'aprovado',
      kyc_data: '2024-02-01',
      kyc_validade: '2025-02-01',
      risco: 'alto',
      pep: false,
    });
  });
});

describe('buildUpdatePatch', () => {
  it('sem mudança, o patch é vazio (KYC vencido segue aprovado)', () => {
    expect(buildUpdatePatch(person, formFromDetail(person))).toEqual({});
  });

  it('manda só o que mudou e usa null para limpar', () => {
    const form = { ...formFromDetail(person), nome: 'Ana S.', email: '', telefone: '1199999' };
    expect(buildUpdatePatch(person, form)).toEqual({
      nome: 'Ana S.',
      email: null,
      telefone: '1199999',
    });
  });

  it('tirar do aprovado limpa a validade', () => {
    const form = { ...formFromDetail(person), kyc_situacao: 'em_analise' as const };
    expect(buildUpdatePatch(person, form)).toEqual({
      kyc_situacao: 'em_analise',
      kyc_validade: null,
    });
  });

  it('o documento só entra enquanto a pessoa não tem um', () => {
    const typed = { ...formFromDetail(person), documento: '123' };
    expect(buildUpdatePatch(person, typed)).toEqual({});
    const without = { ...person, documento: null };
    const typedNew = { ...formFromDetail(without), documento: ' 52998224725 ' };
    expect(buildUpdatePatch(without, typedNew)).toEqual({ documento: '52998224725' });
  });
});
