import { describe, expect, it } from 'vitest';

import { ACCESS_ACTIONS } from '@shared/domain/auditAccess';

import {
  areaLabel,
  AREA_LABELS,
  describeRoute,
  isWriteMethod,
  outcomeOf,
  splitPath,
} from '../../utils/auditRules';

const ID = '3f0c1a52-8a6e-4f1e-9a52-6f0c8f7a1111';

describe('resultado da requisição', () => {
  it('2xx e 3xx deram certo, 4xx foi recusada e 5xx falhou', () => {
    expect(outcomeOf(200)).toBe('ok');
    expect(outcomeOf(204)).toBe('ok');
    expect(outcomeOf(302)).toBe('ok');
    expect(outcomeOf(400)).toBe('recusada');
    expect(outcomeOf(403)).toBe('recusada');
    expect(outcomeOf(409)).toBe('recusada');
    expect(outcomeOf(500)).toBe('erro');
    expect(outcomeOf(503)).toBe('erro');
  });
});

describe('o que entra na trilha', () => {
  it('só escrita; leitura nunca', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'post']) {
      expect(isWriteMethod(method)).toBe(true);
    }
    for (const method of ['GET', 'HEAD', 'OPTIONS']) expect(isWriteMethod(method)).toBe(false);
  });
});

describe('caminho real e rota', () => {
  it('separa onde o módulo está montado dos parâmetros da rota', () => {
    expect(
      splitPath(`/opportunity/investor-relations/parties/${ID}/stage`, '/parties/:id/stage'),
    ).toEqual({ baseUrl: '/opportunity/investor-relations', params: { id: ID } });
  });

  it('rota na raiz do módulo: o caminho todo é o módulo', () => {
    expect(splitPath('/registration/funds', '/')).toEqual({
      baseUrl: '/registration/funds',
      params: {},
    });
    expect(splitPath('/registration/funds/', '/')).toEqual({
      baseUrl: '/registration/funds',
      params: {},
    });
  });

  it('vários parâmetros, na ordem da rota', () => {
    expect(splitPath('/task/queues/q1/items/42/resolve', '/:queue/items/:itemId/resolve')).toEqual({
      baseUrl: '/task/queues',
      params: { queue: 'q1', itemId: '42' },
    });
  });

  it('caminho que não bate com a rota não inventa módulo', () => {
    expect(splitPath('/outra/coisa', '/parties/:id')).toEqual({ baseUrl: '', params: {} });
  });

  it('caracteres especiais no trecho fixo não quebram a busca', () => {
    expect(splitPath('/m/a.b/x', '/a.b/x')).toEqual({ baseUrl: '/m', params: {} });
    expect(splitPath('/m/aXb/x', '/a.b/x')).toEqual({ baseUrl: '', params: {} });
  });
});

describe('descrição da rota', () => {
  it('uma mudança de etapa: módulo, recurso e id vêm da rota, não do conteúdo', () => {
    const d = describeRoute({
      method: 'POST',
      pathname: `/opportunity/investor-relations/parties/${ID}/stage`,
      routePath: '/parties/:id/stage',
    });
    expect(d).toEqual({
      action: 'POST /opportunity/investor-relations/parties/:id/stage',
      summary: 'Registrou · Relações com Investidores',
      area: 'opportunity/investor-relations',
      entity: 'parties',
      entityId: ID,
    });
  });

  it('o verbo segue o método', () => {
    const base = { pathname: '/investment/ledger/entries/9', routePath: '/entries/:id' };
    expect(describeRoute({ ...base, method: 'PATCH' }).summary).toBe(
      'Alterou · Livro de transações',
    );
    expect(describeRoute({ ...base, method: 'PUT' }).summary).toBe('Alterou · Livro de transações');
    expect(describeRoute({ ...base, method: 'DELETE' }).summary).toBe(
      'Excluiu · Livro de transações',
    );
  });

  it('rota na raiz do módulo não tem recurso nem id', () => {
    const d = describeRoute({ method: 'POST', pathname: '/registration/funds', routePath: '/' });
    expect(d.action).toBe('POST /registration/funds');
    expect(d.entity).toBeNull();
    expect(d.entityId).toBeNull();
  });

  it('sem parâmetro id, o primeiro parâmetro é o id do recurso', () => {
    const d = describeRoute({
      method: 'POST',
      pathname: '/task/queues/items/42/resolve',
      routePath: '/items/:itemId/resolve',
    });
    expect(d.entityId).toBe('42');
    expect(d.entity).toBe('items');
  });

  it('módulo sem rótulo aparece pelo próprio caminho', () => {
    expect(areaLabel('modulo/novo')).toBe('modulo/novo');
    expect(areaLabel(null)).toBeNull();
    const d = describeRoute({ method: 'POST', pathname: '/modulo/novo/x', routePath: '/x' });
    expect(d.summary).toBe('Registrou · modulo/novo');
  });
});

describe('catálogos', () => {
  it('todo acesso tem texto para a tela', () => {
    expect(Object.keys(ACCESS_ACTIONS).sort()).toEqual(
      ['login', 'login_recusado', 'logout', 'senha_codigo', 'senha_redefinida'].sort(),
    );
  });

  it('o módulo de Auditoria também tem rótulo', () => {
    expect(AREA_LABELS['management/audit']).toBe('Auditoria');
  });
});
