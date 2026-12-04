import { describe, expect, it } from 'vitest';

import {
  contractFormSchema,
  newProviderFormSchema,
  providerFormSchema,
  type ContractForm,
  type ProviderRecord,
} from '../../schemas/provider.schemas';
import { buildPatch, contractPayload, formFromRecord, websiteHref } from '../../utils/providerForm';
import { parseProviderListState, withProviderListState } from '../../utils/providerQuery';

const record: ProviderRecord = {
  nome: null,
  razao_social: 'VORTX DTVM LTDA',
  codigo_cvm: '12345',
  codigo_anbima: null,
  situacao: 'ativo',
  site: 'www.vortx.com.br',
  email: null,
  telefone: null,
  endereco: null,
  cidade: null,
  uf: 'SP',
  cep: '01310100',
  observacoes: null,
};

describe('a ficha no formulário', () => {
  it('campo vazio vira texto vazio e o CEP aparece com hífen', () => {
    const form = formFromRecord(record);
    expect(form.nome).toBe('');
    expect(form.cep).toBe('01310-100');
    expect(form.situacao).toBe('ativo');
  });

  it('só vai para a API o que mudou; esvaziar manda null; o CEP compara pelos dígitos', () => {
    const form = {
      ...formFromRecord(record),
      nome: 'VORTX',
      site: '',
      cep: '01310100',
    };
    expect(buildPatch(record, form)).toEqual({ nome: 'VORTX', site: null });
  });

  it('a situação nunca limpa e sem mudança não manda nada', () => {
    expect(buildPatch(record, formFromRecord(record))).toEqual({});
  });
});

describe('a validação do formulário da ficha', () => {
  const base = formFromRecord(record);

  it('confere o código CVM, o CEP, a UF e o e-mail', () => {
    expect(providerFormSchema.safeParse({ ...base, codigo_cvm: '12a' }).success).toBe(false);
    expect(providerFormSchema.safeParse({ ...base, cep: '123' }).success).toBe(false);
    expect(providerFormSchema.safeParse({ ...base, uf: 'SPP' }).success).toBe(false);
    expect(providerFormSchema.safeParse({ ...base, email: 'sem-arroba' }).success).toBe(false);
    expect(providerFormSchema.safeParse({ ...base, uf: 'rj' }).success).toBe(true);
  });

  it('o prestador novo pede 14 dígitos de CNPJ e um nome', () => {
    expect(
      newProviderFormSchema.safeParse({ cnpj: '22.610.500/0001-88', nome: 'VORTX' }).success
    ).toBe(true);
    expect(newProviderFormSchema.safeParse({ cnpj: '2261050', nome: 'VORTX' }).success).toBe(false);
    expect(newProviderFormSchema.safeParse({ cnpj: '22610500000188', nome: ' ' }).success).toBe(
      false
    );
  });
});

describe('o contrato', () => {
  const form: ContractForm = {
    funcao: 'administrador',
    outra_funcao: '',
    fundo_id: '',
    referencia: 'CT-2026/01',
    inicio: '2026-01-10',
    fim: '',
    aviso_previo_dias: '90',
    nivel_de_servico: '',
    observacoes: '',
  };

  it('o campo vazio não vai e o aviso prévio vai como número', () => {
    expect(contractPayload(form)).toEqual({
      funcao: 'administrador',
      referencia: 'CT-2026/01',
      inicio: '2026-01-10',
      aviso_previo_dias: 90,
    });
  });

  it('o texto da função só vale em "outro"', () => {
    expect(contractPayload({ ...form, outra_funcao: 'sobra' })).not.toHaveProperty('outra_funcao');
    expect(
      contractPayload({ ...form, funcao: 'outro', outra_funcao: 'Assessor jurídico' })
    ).toMatchObject({ funcao: 'outro', outra_funcao: 'Assessor jurídico' });
  });

  it('a validação pede a função digitada, o fim depois do começo e o aviso de 0 a 720', () => {
    expect(contractFormSchema.safeParse(form).success).toBe(true);
    expect(contractFormSchema.safeParse({ ...form, funcao: 'outro' }).success).toBe(false);
    expect(contractFormSchema.safeParse({ ...form, fim: '2025-12-31' }).success).toBe(false);
    expect(contractFormSchema.safeParse({ ...form, aviso_previo_dias: '721' }).success).toBe(false);
    expect(contractFormSchema.safeParse({ ...form, aviso_previo_dias: 'x' }).success).toBe(false);
    expect(contractFormSchema.safeParse({ ...form, referencia: ' ' }).success).toBe(false);
  });
});

describe('o endereço do site', () => {
  it('ganha o esquema quando falta', () => {
    expect(websiteHref('www.vortx.com.br')).toBe('https://www.vortx.com.br');
    expect(websiteHref('http://vortx.com.br')).toBe('http://vortx.com.br');
  });
});

describe('o estado da lista na URL', () => {
  it('lê o CNPJ e a aba, e ignora valor inválido', () => {
    const params = new URLSearchParams('prestador=22610500000188&ficha=contratos');
    expect(parseProviderListState(params)).toEqual({
      openCnpj: '22610500000188',
      tab: 'contratos',
    });
    expect(parseProviderListState(new URLSearchParams('prestador=abc&ficha=xyz'))).toEqual({
      openCnpj: null,
      tab: 'resumo',
    });
  });

  it('abrir outro prestador volta para o resumo; a aba resumo sai da URL', () => {
    const current = new URLSearchParams('prestador=22610500000188&ficha=contratos');
    expect(withProviderListState(current, { openCnpj: '59281253000123' }).toString()).toBe(
      'prestador=59281253000123'
    );
    expect(withProviderListState(current, { tab: 'resumo' }).toString()).toBe(
      'prestador=22610500000188'
    );
    expect(withProviderListState(current, { openCnpj: null }).toString()).toBe('');
  });
});
