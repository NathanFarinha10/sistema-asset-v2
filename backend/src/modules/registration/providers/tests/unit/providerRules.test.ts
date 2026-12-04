import { describe, expect, it } from 'vitest';

import {
  applyProviderEdit,
  checkContact,
  checkContract,
  checkNewProvider,
  checkTermination,
  collectLinks,
  commonName,
  contractState,
  EMPTY_PROVIDER,
  isLiveContract,
  matchesSearch,
  resolveContractRole,
  type FundProviderLine,
  type ProviderFields,
} from '../../utils/providerRules';

const TODAY = '2026-12-04';
const by = { author: 'user-1', at: new Date('2026-12-04T12:00:00Z') };

// CNPJs com os dígitos verificadores corretos.
const BTG = '59281253000123';
const ITAU = '33000167000101';

const edit = (patch: Partial<ProviderFields>, current = EMPTY_PROVIDER) =>
  applyProviderEdit(current, {}, patch, by);

describe('edição da ficha do prestador', () => {
  it('muda só o campo pedido e marca a fonte dele como manual, com o autor', () => {
    const r = edit({ cvmCode: '12345', legalName: 'BTG PACTUAL SERVICOS LTDA' });
    expect(r).toMatchObject({ ok: true, changed: ['razao_social', 'codigo_cvm'] });
    if (!r.ok) return;
    expect(r.fields.status).toBe('ativo');
    expect(r.fieldSources.cvmCode).toMatchObject({ fonte: 'manual', autor: 'user-1' });
    expect(r.fieldSources.anbimaCode).toBeUndefined();
  });

  it('o valor igual ao que já está não conta como mudança', () => {
    const base = { ...EMPTY_PROVIDER, cvmCode: '12345' };
    expect(edit({ cvmCode: '12345' }, base)).toMatchObject({ ok: true, changed: [] });
  });

  it('nulo limpa o campo, inclusive o nome de uso', () => {
    const base = { ...EMPTY_PROVIDER, name: 'BTG' };
    const r = edit({ name: null }, base);
    expect(r).toMatchObject({ ok: true, changed: ['nome'] });
    if (r.ok) expect(r.fields.name).toBeNull();
  });

  it('confere o código CVM, o código ANBIMA, o CEP, a UF e o site', () => {
    expect(edit({ cvmCode: '12a45' })).toMatchObject({ ok: false, code: 'CODIGO_CVM_INVALIDO' });
    expect(edit({ anbimaCode: 'AB 12' })).toMatchObject({
      ok: false,
      code: 'CODIGO_ANBIMA_INVALIDO',
    });
    expect(edit({ zip: '01310-100' })).toMatchObject({ ok: false, code: 'CEP_INVALIDO' });
    expect(edit({ zip: '01310100' })).toMatchObject({ ok: true });
    expect(edit({ state: 'XX' })).toMatchObject({ ok: false, code: 'UF_INVALIDA' });
    expect(edit({ website: 'sem ponto' })).toMatchObject({ ok: false, code: 'SITE_INVALIDO' });
    expect(edit({ website: 'www.btgpactual.com' })).toMatchObject({ ok: true });
  });
});

describe('o prestador novo e o contato', () => {
  it('o CNPJ confere os dígitos e o nome é obrigatório', () => {
    expect(checkNewProvider({ cnpj: BTG, name: 'BTG' })).toEqual({ ok: true });
    expect(checkNewProvider({ cnpj: '11111111111111', name: 'BTG' })).toMatchObject({
      code: 'CNPJ_INVALIDO',
    });
    expect(checkNewProvider({ cnpj: BTG, name: ' ' })).toMatchObject({ code: 'NOME_OBRIGATORIO' });
  });

  it('o contato tem nome e não começa no futuro', () => {
    expect(checkContact({ name: 'Ana', validFrom: TODAY }, TODAY)).toEqual({ ok: true });
    expect(checkContact({ name: 'A', validFrom: TODAY }, TODAY)).toMatchObject({
      code: 'NOME_OBRIGATORIO',
    });
    expect(checkContact({ name: 'Ana', validFrom: '2026-12-05' }, TODAY)).toMatchObject({
      code: 'VIGENCIA_FUTURA',
    });
  });
});

describe('a função do contrato', () => {
  it('uma função fixa vai como o código; "outro" pede o texto', () => {
    expect(resolveContractRole('custodiante', null)).toEqual({ ok: true, role: 'custodiante' });
    expect(resolveContractRole('outro', '  Assessor   jurídico ')).toEqual({
      ok: true,
      role: 'Assessor jurídico',
    });
    expect(resolveContractRole('outro', null)).toMatchObject({ code: 'FUNCAO_OUTRA_VAZIA' });
    expect(resolveContractRole('outro', 'x'.repeat(81))).toMatchObject({
      code: 'FUNCAO_OUTRA_LONGA',
    });
  });

  it('o texto digitado não pode ser um código', () => {
    expect(resolveContractRole('outro', 'Custodiante')).toMatchObject({
      code: 'FUNCAO_INVALIDA',
    });
  });
});

describe('o contrato', () => {
  const draft = { reference: 'CT-2026/01', validFrom: '2026-01-10', validTo: null, noticeDays: 90 };

  it('aceita o contrato sem fim previsto e com começo futuro', () => {
    expect(checkContract(draft)).toEqual({ ok: true });
    expect(checkContract({ ...draft, validFrom: '2027-01-01' })).toEqual({ ok: true });
  });

  it('recusa sem referência, com fim antes do começo e com aviso fora da faixa', () => {
    expect(checkContract({ ...draft, reference: ' ' })).toMatchObject({
      code: 'CONTRATO_SEM_REFERENCIA',
    });
    expect(checkContract({ ...draft, validTo: '2025-12-31' })).toMatchObject({
      code: 'VIGENCIA_INVALIDA',
    });
    expect(checkContract({ ...draft, noticeDays: 721 })).toMatchObject({
      code: 'AVISO_PREVIO_INVALIDO',
    });
    expect(checkContract({ ...draft, noticeDays: -1 })).toMatchObject({
      code: 'AVISO_PREVIO_INVALIDO',
    });
  });

  it('o estado de hoje: rescindido, a iniciar, vencido, a vencer ou vigente', () => {
    const state = (c: { validFrom: string; validTo: string | null; terminatedOn?: string }) =>
      contractState({ terminatedOn: null, ...c }, TODAY);
    expect(state({ validFrom: '2026-01-01', validTo: null, terminatedOn: '2026-06-01' })).toBe(
      'rescindido',
    );
    expect(state({ validFrom: '2027-01-01', validTo: null })).toBe('a_iniciar');
    expect(state({ validFrom: '2025-01-01', validTo: '2026-12-03' })).toBe('vencido');
    expect(state({ validFrom: '2025-01-01', validTo: '2026-12-04' })).toBe('a_vencer');
    expect(state({ validFrom: '2025-01-01', validTo: '2027-06-01' })).toBe('vigente');
    expect(state({ validFrom: '2025-01-01', validTo: null })).toBe('vigente');
  });

  it('só o vigente e o a vencer contam como contrato em vigor', () => {
    expect(isLiveContract('vigente')).toBe(true);
    expect(isLiveContract('a_vencer')).toBe(true);
    expect(isLiveContract('vencido')).toBe(false);
    expect(isLiveContract('rescindido')).toBe(false);
    expect(isLiveContract('a_iniciar')).toBe(false);
  });

  it('a rescisão fica entre o começo e hoje, e uma só vez', () => {
    const contract = { validFrom: '2026-01-10', terminatedOn: null };
    expect(checkTermination(contract, '2026-12-01', TODAY)).toEqual({ ok: true });
    expect(checkTermination(contract, '2026-12-05', TODAY)).toMatchObject({
      code: 'DATA_DE_RESCISAO_INVALIDA',
    });
    expect(checkTermination(contract, '2026-01-09', TODAY)).toMatchObject({
      code: 'DATA_DE_RESCISAO_INVALIDA',
    });
    expect(
      checkTermination({ ...contract, terminatedOn: '2026-06-01' }, '2026-07-01', TODAY),
    ).toMatchObject({ code: 'CONTRATO_JA_RESCINDIDO' });
  });
});

describe('quem o prestador atende, a partir dos fundos', () => {
  const lines: FundProviderLine[] = [
    {
      fundId: 'f1',
      fundName: 'High Crédito FIDC',
      fixed: [
        { role: 'administrador', cnpj: BTG, name: 'BTG Pactual Serviços Financeiros' },
        { role: 'custodiante', cnpj: BTG, name: 'BTG Pactual Serviços Financeiros' },
        { role: 'auditor', cnpj: null, name: 'KPMG' },
        { role: 'escriturador', cnpj: '00000000000000', name: 'Sem CNPJ de verdade' },
      ],
      extras: [{ role: 'Assessor jurídico', cnpj: ITAU, name: 'Escritório X' }],
    },
    {
      fundId: 'f2',
      fundName: 'High FII',
      fixed: [{ role: 'administrador', cnpj: BTG, name: 'BTG Pactual' }],
      extras: [],
    },
  ];

  it('junta as funções e os fundos por CNPJ', () => {
    const { links } = collectLinks(lines);
    expect(links.filter((l) => l.cnpj === BTG).map((l) => `${l.fundId}:${l.role}`)).toEqual([
      'f1:administrador',
      'f1:custodiante',
      'f2:administrador',
    ]);
    expect(links.find((l) => l.cnpj === ITAU)).toMatchObject({
      role: 'Assessor jurídico',
      fundId: 'f1',
    });
  });

  it('CNPJ ausente ou de preenchimento não identifica o prestador', () => {
    const { links } = collectLinks(lines);
    expect(links.some((l) => l.role === 'auditor')).toBe(false);
    expect(links.some((l) => l.role === 'escriturador')).toBe(false);
  });

  it('o mesmo CNPJ na mesma função do mesmo fundo conta uma vez', () => {
    const twice: FundProviderLine = {
      ...lines[1],
      extras: [{ role: 'administrador', cnpj: BTG, name: 'BTG' }],
    };
    expect(collectLinks([twice]).links).toHaveLength(1);
  });

  it('o nome é o que mais aparece nos fundos; no empate, o primeiro em ordem alfabética', () => {
    const { names } = collectLinks(lines);
    expect(commonName(names.get(BTG))).toBe('BTG Pactual Serviços Financeiros');
    expect(
      commonName(
        new Map([
          ['B', 1],
          ['A', 1],
        ]),
      ),
    ).toBe('A');
    expect(commonName(undefined)).toBeNull();
  });
});

describe('a busca', () => {
  const provider = {
    name: 'BTG Pactual',
    legalName: 'BTG Pactual Serviços Financeiros S.A.',
    cnpj: BTG,
    cvmCode: '123',
  };

  it('casa com nome sem acento, razão social, CNPJ (a partir de 3 dígitos) e código CVM', () => {
    expect(matchesSearch(provider, 'servicos')).toBe(true);
    expect(matchesSearch(provider, 'pactual')).toBe(true);
    expect(matchesSearch(provider, '59.281')).toBe(true);
    expect(matchesSearch(provider, '123')).toBe(true);
    expect(matchesSearch(provider, 'itau')).toBe(false);
    expect(matchesSearch(provider, '')).toBe(true);
  });
});
