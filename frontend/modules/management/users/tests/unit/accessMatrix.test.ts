import { describe, expect, it } from 'vitest';

import type { AccessPolicy } from '../../schemas/access.schemas';
import {
  adjustedRoles,
  adjustmentFor,
  capabilityCell,
  capitalize,
  pageCell,
  pageOverridesOf,
  pageSections,
} from '../../utils/accessMatrix';

const policy: AccessPolicy = {
  papeis: [
    { nome: 'Administrador', descricao: '', travado: true },
    { nome: 'Operações', descricao: '', travado: false },
    { nome: 'Trader', descricao: '', travado: false },
  ],
  capacidades: [
    {
      id: 'lancar_boleta',
      nome: 'lançar boleta',
      padrao: ['Administrador', 'Operações'],
      atual: ['Administrador', 'Trader'],
    },
  ],
  paginas: [
    { papel: 'Trader', pagina_id: 'auditoria', visivel: true },
    { papel: 'Operações', pagina_id: 'novos-ativos', visivel: false },
  ],
};

describe('capabilityCell', () => {
  it('mostra o que vale, o padrão e se foi ajustado', () => {
    expect(capabilityCell(policy, 'lancar_boleta', 'Operações')).toEqual({
      on: false,
      byDefault: true,
      adjusted: true,
    });
    expect(capabilityCell(policy, 'lancar_boleta', 'Trader')).toEqual({
      on: true,
      byDefault: false,
      adjusted: true,
    });
    expect(capabilityCell(policy, 'lancar_boleta', 'Administrador').adjusted).toBe(false);
  });
});

describe('pageCell', () => {
  it('aplica o ajuste do papel por cima do padrão', () => {
    expect(pageCell(policy, 'auditoria', 'Trader')).toEqual({
      on: true,
      byDefault: false,
      adjusted: true,
    });
    expect(pageCell(policy, 'usuarios', 'Trader').on).toBe(false);
    expect(pageOverridesOf(policy, 'Operações')).toEqual({
      visible: [],
      hidden: ['novos-ativos'],
    });
  });
});

describe('ajustes', () => {
  it('igual ao padrão restaura (nulo); diferente grava', () => {
    expect(adjustmentFor(true, true)).toBeNull();
    expect(adjustmentFor(false, true)).toBe(false);
    expect(adjustmentFor(true, false)).toBe(true);
  });

  it('lista os papéis com algum ajuste', () => {
    expect(adjustedRoles(policy)).toEqual(['Operações', 'Trader']);
  });
});

describe('apresentação', () => {
  it('capitaliza o nome da capacidade', () => {
    expect(capitalize('lançar boleta')).toBe('Lançar boleta');
  });

  it('lista as páginas-mãe por seção, sem as visões', () => {
    const sections = pageSections();
    expect(sections.map((section) => section.id)).toContain('gestao');
    const gestao = sections.find((section) => section.id === 'gestao');
    expect(gestao?.pages.map((page) => page.id)).toEqual(['usuarios', 'auditoria', 'pessoas-org']);
  });
});
