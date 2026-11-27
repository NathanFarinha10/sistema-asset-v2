import { describe, expect, it } from 'vitest';

import { managerFormSchema, type ManagerRecord } from '../../schemas/manager.schemas';
import { buildPatch, formFromRecord, websiteHref } from '../../utils/managerForm';
import { formatZip } from '../../utils/managerLabels';

const RECORD: ManagerRecord = {
  razao_social: 'HIGH ASSET LTDA',
  codigo_cvm: '12345',
  codigo_anbima: null,
  categoria_cvm: 'gestor_de_recursos',
  ato_autorizacao: null,
  data_autorizacao: null,
  inicio_atividades: '2015-03-02',
  situacao: 'ativa',
  site: null,
  email: null,
  telefone: null,
  endereco: null,
  cidade: null,
  uf: 'SP',
  cep: '01310100',
  observacoes: null,
};

describe('formulário da ficha da gestora', () => {
  it('mostra o campo vazio como texto vazio e o CEP com hífen', () => {
    const form = formFromRecord(RECORD);
    expect(form.codigo_anbima).toBe('');
    expect(form.cep).toBe('01310-100');
    expect(form.categoria_cvm).toBe('gestor_de_recursos');
  });

  it('sem mudança, não manda nada', () => {
    expect(buildPatch(RECORD, formFromRecord(RECORD))).toEqual({});
  });

  it('manda só o que mudou; o CEP compara pelos dígitos', () => {
    const form = { ...formFromRecord(RECORD), codigo_anbima: 'AB12', cep: '01310100' };
    expect(buildPatch(RECORD, form)).toEqual({ codigo_anbima: 'AB12' });
  });

  it('campo esvaziado vai como nulo, que limpa', () => {
    const form = { ...formFromRecord(RECORD), codigo_cvm: '', razao_social: '' };
    expect(buildPatch(RECORD, form)).toEqual({ codigo_cvm: null, razao_social: null });
  });

  it('o CEP digitado com hífen vai só com os dígitos', () => {
    const form = { ...formFromRecord(RECORD), cep: '20040-020' };
    expect(buildPatch(RECORD, form)).toEqual({ cep: '20040020' });
  });

  it('a situação nunca limpa', () => {
    const form = { ...formFromRecord(RECORD), situacao: 'suspensa' as const };
    expect(buildPatch(RECORD, form)).toEqual({ situacao: 'suspensa' });
  });
});

describe('validação do formulário', () => {
  const base = formFromRecord(RECORD);

  it('aceita a ficha como está', () => {
    expect(managerFormSchema.safeParse(base).success).toBe(true);
  });

  it('recusa código CVM com letra, e-mail ruim, UF e CEP fora do formato', () => {
    expect(managerFormSchema.safeParse({ ...base, codigo_cvm: '12a' }).success).toBe(false);
    expect(managerFormSchema.safeParse({ ...base, email: 'sem-arroba' }).success).toBe(false);
    expect(managerFormSchema.safeParse({ ...base, uf: 'SPP' }).success).toBe(false);
    expect(managerFormSchema.safeParse({ ...base, cep: '123' }).success).toBe(false);
  });

  it('a UF vai em maiúscula', () => {
    const parsed = managerFormSchema.safeParse({ ...base, uf: 'rj' });
    expect(parsed.success && parsed.data.uf).toBe('RJ');
  });
});

describe('apoio de tela', () => {
  it('põe o esquema no site que não o tem', () => {
    expect(websiteHref('www.high.com.br')).toBe('https://www.high.com.br');
    expect(websiteHref('http://high.com.br')).toBe('http://high.com.br');
  });

  it('formata o CEP só quando tem 8 dígitos', () => {
    expect(formatZip('01310100')).toBe('01310-100');
    expect(formatZip('123')).toBe('123');
    expect(formatZip(null)).toBeNull();
  });
});
