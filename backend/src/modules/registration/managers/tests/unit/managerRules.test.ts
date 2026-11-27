import { describe, expect, it } from 'vitest';

import {
  applyManagerEdit,
  checkOfficer,
  documentState,
  EMPTY_MANAGER,
  managerIssues,
  matchesSearch,
  resolveOfficerRole,
  type ManagerFields,
} from '../../utils/managerRules';

const TODAY = '2026-11-27';
const by = { author: 'user-1', at: new Date('2026-11-27T12:00:00Z'), today: TODAY };

const edit = (patch: Partial<ManagerFields>, current = EMPTY_MANAGER) =>
  applyManagerEdit(current, {}, patch, by);

describe('edição da ficha da gestora', () => {
  it('muda só o campo pedido e marca a fonte dele como manual, com o autor', () => {
    const r = edit({ cvmCode: '12345', legalName: 'HIGH ASSET LTDA' });
    expect(r).toMatchObject({ ok: true, changed: ['razao_social', 'codigo_cvm'] });
    if (!r.ok) return;
    expect(r.fields.cvmCode).toBe('12345');
    expect(r.fields.status).toBe('ativa');
    expect(r.fieldSources.cvmCode).toMatchObject({ fonte: 'manual', autor: 'user-1' });
    expect(r.fieldSources.anbimaCode).toBeUndefined();
  });

  it('o valor igual ao que já está não conta como mudança', () => {
    const base = { ...EMPTY_MANAGER, cvmCode: '12345' };
    expect(edit({ cvmCode: '12345' }, base)).toMatchObject({ ok: true, changed: [] });
  });

  it('nulo limpa o campo', () => {
    const base = { ...EMPTY_MANAGER, website: 'www.high.com.br' };
    const r = edit({ website: null }, base);
    expect(r).toMatchObject({ ok: true, changed: ['site'] });
    if (r.ok) expect(r.fields.website).toBeNull();
  });

  it('confere o código CVM, o código ANBIMA, o CEP, a UF e o site', () => {
    expect(edit({ cvmCode: '12a45' })).toMatchObject({ ok: false, code: 'CODIGO_CVM_INVALIDO' });
    expect(edit({ cvmCode: '12345678901' })).toMatchObject({
      ok: false,
      code: 'CODIGO_CVM_INVALIDO',
    });
    expect(edit({ anbimaCode: 'AB 12' })).toMatchObject({
      ok: false,
      code: 'CODIGO_ANBIMA_INVALIDO',
    });
    expect(edit({ zip: '01310-100' })).toMatchObject({ ok: false, code: 'CEP_INVALIDO' });
    expect(edit({ zip: '01310100' })).toMatchObject({ ok: true });
    expect(edit({ state: 'XX' })).toMatchObject({ ok: false, code: 'UF_INVALIDA' });
    expect(edit({ state: 'SP' })).toMatchObject({ ok: true });
    expect(edit({ website: 'sem espaço nem ponto' })).toMatchObject({
      ok: false,
      code: 'SITE_INVALIDO',
    });
    expect(edit({ website: 'https://www.high.com.br/contato' })).toMatchObject({ ok: true });
    expect(edit({ website: 'high.com.br' })).toMatchObject({ ok: true });
  });

  it('a autorização e o início das atividades não podem ser no futuro', () => {
    expect(edit({ authorizationDate: '2026-11-28' })).toMatchObject({
      ok: false,
      code: 'DATA_FUTURA',
    });
    expect(edit({ startedOn: '2027-01-01' })).toMatchObject({ ok: false, code: 'DATA_FUTURA' });
    expect(edit({ authorizationDate: TODAY, startedOn: '2015-03-02' })).toMatchObject({ ok: true });
  });
});

describe('responsáveis', () => {
  const draft = { role: 'diretor_gestao' as const, name: 'Ana Souza', validFrom: TODAY };

  it('aceita o diretor quando o cargo está livre', () => {
    expect(checkOfficer(draft, [], TODAY)).toEqual({ ok: true });
  });

  it('o diretor é um só por cargo, vigente', () => {
    expect(checkOfficer(draft, [{ role: 'diretor_gestao' }], TODAY)).toMatchObject({
      ok: false,
      code: 'CARGO_JA_OCUPADO',
    });
    expect(checkOfficer(draft, [{ role: 'diretor_risco' }], TODAY)).toEqual({ ok: true });
  });

  it('o cargo digitado em "outro" pode se repetir', () => {
    const other = { ...draft, role: 'Analista de PLD' };
    expect(checkOfficer(other, [{ role: 'Analista de PLD' }], TODAY)).toEqual({ ok: true });
  });

  it('pede o nome e não começa no futuro', () => {
    expect(checkOfficer({ ...draft, name: ' ' }, [], TODAY)).toMatchObject({
      ok: false,
      code: 'NOME_OBRIGATORIO',
    });
    expect(checkOfficer({ ...draft, validFrom: '2026-12-01' }, [], TODAY)).toMatchObject({
      ok: false,
      code: 'VIGENCIA_FUTURA',
    });
  });
});

describe('cargo "outro"', () => {
  it('o diretor escolhido vale como está, sem texto', () => {
    expect(resolveOfficerRole('diretor_risco', null)).toEqual({ ok: true, role: 'diretor_risco' });
    expect(resolveOfficerRole('diretor_risco', 'ignorado')).toEqual({
      ok: true,
      role: 'diretor_risco',
    });
  });

  it('em "outro" grava o texto digitado, sem espaço sobrando', () => {
    expect(resolveOfficerRole('outro', '  Analista   de  PLD ')).toEqual({
      ok: true,
      role: 'Analista de PLD',
    });
  });

  it('em "outro" pede o texto, de 2 a 80 caracteres', () => {
    expect(resolveOfficerRole('outro', null)).toMatchObject({
      ok: false,
      code: 'CARGO_OUTRO_VAZIO',
    });
    expect(resolveOfficerRole('outro', ' a ')).toMatchObject({
      ok: false,
      code: 'CARGO_OUTRO_VAZIO',
    });
    expect(resolveOfficerRole('outro', 'x'.repeat(81))).toMatchObject({
      ok: false,
      code: 'CARGO_OUTRO_LONGO',
    });
  });

  it('o texto não pode ser um código de cargo', () => {
    expect(resolveOfficerRole('outro', 'diretor_gestao')).toMatchObject({
      ok: false,
      code: 'CARGO_INVALIDO',
    });
    expect(resolveOfficerRole('outro', 'Outro')).toMatchObject({
      ok: false,
      code: 'CARGO_INVALIDO',
    });
  });
});

describe('validade do documento', () => {
  it('separa vencido, a vencer em 30 dias, vigente e sem validade', () => {
    expect(documentState(null, TODAY)).toBe('sem_validade');
    expect(documentState('2026-11-26', TODAY)).toBe('vencido');
    expect(documentState(TODAY, TODAY)).toBe('a_vencer');
    expect(documentState('2026-12-27', TODAY)).toBe('a_vencer');
    expect(documentState('2026-12-28', TODAY)).toBe('vigente');
  });
});

describe('pendências da gestora', () => {
  const complete = {
    status: 'ativa' as const,
    cvmCode: '12345',
    openRoles: ['diretor_gestao', 'diretor_compliance', 'diretor_risco'],
    documentValidities: [null, '2027-06-30'],
  };

  it('a ficha completa não tem pendência', () => {
    expect(managerIssues(complete, TODAY)).toEqual([]);
  });

  it('aponta o que falta: código CVM e os diretores de gestão, compliance e risco', () => {
    expect(
      managerIssues({ ...complete, cvmCode: null, openRoles: ['diretor_pld'] }, TODAY),
    ).toEqual([
      'sem_codigo_cvm',
      'sem_diretor_gestao',
      'sem_diretor_compliance',
      'sem_diretor_risco',
    ]);
  });

  it('aponta documento vencido e documento a vencer', () => {
    const issues = managerIssues(
      { ...complete, documentValidities: ['2026-10-01', '2026-12-10', null] },
      TODAY,
    );
    expect(issues).toEqual(['documento_vencido', 'documento_a_vencer']);
  });

  it('gestora suspensa ou encerrada não pede nada', () => {
    expect(
      managerIssues({ ...complete, status: 'suspensa', cvmCode: null, openRoles: [] }, TODAY),
    ).toEqual([]);
    expect(managerIssues({ ...complete, status: 'encerrada', openRoles: [] }, TODAY)).toEqual([]);
  });
});

describe('busca', () => {
  const manager = {
    name: 'HIGH GESTÃO E INVESTIMENTOS',
    legalName: 'High Gestão e Investimentos Ltda',
    cnpj: '08647754000140',
    cvmCode: '12345',
  };

  it('acha pelo nome, sem acento nem maiúscula, e pela razão social', () => {
    expect(matchesSearch(manager, 'gestao')).toBe(true);
    expect(matchesSearch(manager, 'investimentos ltda')).toBe(true);
    expect(matchesSearch(manager, 'outra')).toBe(false);
    expect(matchesSearch(manager, '  ')).toBe(true);
  });

  it('acha pelo CNPJ (com máscara) e pelo código CVM exato', () => {
    expect(matchesSearch(manager, '08.647.754')).toBe(true);
    expect(matchesSearch(manager, '12345')).toBe(true);
    expect(matchesSearch(manager, '99999')).toBe(false);
  });
});
