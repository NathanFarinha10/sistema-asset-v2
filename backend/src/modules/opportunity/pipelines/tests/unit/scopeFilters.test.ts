import { describe, expect, it, vi } from 'vitest';

// Só se montam filtros: nenhuma consulta roda, e o cliente do banco é trocado por um objeto vazio.
vi.mock('@shared/database/prisma', () => ({ prisma: {} }));

import type { ManagerScope } from '@shared/domain/managerScope';

import {
  operationalScopeWhere,
  opportunityScopeWhere,
  structuringScopeWhere,
  targetScopeWhere,
} from '../../repositories/scopeRepository';

const ASSET = '11111111000111';
const MEMBER: ManagerScope = { userId: 'u1', all: false, managerCnpjs: [ASSET] };
const ALL: ManagerScope = { userId: 'u2', all: true, managerCnpjs: [] };

/** O filtro dos fundos da gestora: a gestora vigente do fundo está entre as da pessoa. */
const FUND_OF_MEMBER = {
  versions: { some: { knownTo: null, validTo: null, managerCnpj: { in: [ASSET] } } },
};

describe('filtros de escopo dos funis de Oportunidades', () => {
  it('quem vê todas não filtra nada', () => {
    expect(opportunityScopeWhere(ALL)).toEqual({});
    expect(structuringScopeWhere(ALL)).toEqual({});
    expect(operationalScopeWhere(ALL)).toEqual({});
    expect(targetScopeWhere(ALL)).toEqual({});
  });

  it('a oportunidade sem fundo é de todos; com fundo, só das gestoras da pessoa', () => {
    expect(opportunityScopeWhere(MEMBER)).toEqual({
      OR: [{ fundId: null }, { fund: FUND_OF_MEMBER }],
    });
  });

  it('o fundo em estruturação confere o fundo próprio e o da oportunidade de origem', () => {
    const where = structuringScopeWhere(MEMBER);
    expect(where).toEqual({
      AND: [
        { OR: [{ fundId: null }, { fund: FUND_OF_MEMBER }] },
        {
          OR: [
            { opportunityId: null },
            { opportunity: { is: { OR: [{ fundId: null }, { fund: FUND_OF_MEMBER }] } } },
          ],
        },
      ],
    });
  });

  it('o fundo operacionalizado e a meta são sempre de um fundo: só os da gestora da pessoa', () => {
    expect(operationalScopeWhere(MEMBER)).toEqual({ fund: FUND_OF_MEMBER });
    expect(targetScopeWhere(MEMBER)).toEqual({ fund: FUND_OF_MEMBER });
  });

  it('quem não tem vínculo nenhum não alcança fundo nenhum (lista vazia de gestoras)', () => {
    const nobody: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };
    const noFunds = {
      versions: { some: { knownTo: null, validTo: null, managerCnpj: { in: [] } } },
    };
    expect(operationalScopeWhere(nobody)).toEqual({ fund: noFunds });
    // O que não tem fundo (pré-fundo) continua aberto, mesmo para quem não tem vínculo.
    expect(opportunityScopeWhere(nobody)).toEqual({
      OR: [{ fundId: null }, { fund: noFunds }],
    });
  });
});
