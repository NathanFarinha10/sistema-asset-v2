import { describe, expect, it } from 'vitest';

import {
  canAccessSection,
  canSeePage,
  hiddenPageIds,
  NO_PAGE_OVERRIDES,
  sectionEntryRoute,
  visibleSections,
} from '../../access';
import { canDo, registerCapabilityResolver } from '../../capabilities';
import { SECTIONS } from '@/shared/config/navigation';

describe('canSeePage (padrão)', () => {
  it('as páginas de Gestão têm regra própria, mais restrita que a seção', () => {
    expect(canSeePage('Administrador', 'usuarios')).toBe(true);
    expect(canSeePage('Diretor de gestão', 'usuarios')).toBe(false);
    expect(canSeePage('Diretor de risco e compliance', 'auditoria')).toBe(true);
    expect(canSeePage('Diretor de gestão', 'auditoria')).toBe(false);
    expect(canSeePage('Diretor de gestão', 'pessoas-org')).toBe(true);
  });

  it('as demais páginas seguem a seção', () => {
    expect(canSeePage('Operações', 'novos-ativos')).toBe(false);
    expect(canSeePage('Comercial e RI', 'novos-ativos')).toBe(true);
  });
});

describe('canSeePage (ajuste do Administrador)', () => {
  it('esconde uma página que o padrão mostraria', () => {
    const overrides = { visible: [], hidden: ['novos-ativos'] };
    expect(canSeePage('Comercial e RI', 'novos-ativos', overrides)).toBe(false);
  });

  it('mostra uma página que o padrão esconderia', () => {
    const overrides = { visible: ['auditoria'], hidden: [] };
    expect(canSeePage('Gestor de portfólio', 'auditoria', overrides)).toBe(true);
  });

  it('o Administrador nunca perde página', () => {
    expect(canSeePage('Administrador', 'usuarios', { visible: [], hidden: ['usuarios'] })).toBe(
      true
    );
  });

  it('a visão segue a página-mãe', () => {
    const child = SECTIONS.flatMap((section) =>
      section.groups.flatMap((group) => group.pages)
    ).find((page) => page.parent);
    expect(child).toBeDefined();
    const hidden = { visible: [], hidden: [child!.parent!] };
    expect(canSeePage('Operações', child!.id, hidden)).toBe(false);
  });
});

describe('seções e menu', () => {
  it('a seção some quando o papel não vê nenhuma página dela', () => {
    const everyGestaoPage = SECTIONS.find((section) => section.id === 'gestao')!
      .groups.flatMap((group) => group.pages)
      .map((page) => page.id);
    const overrides = { visible: [], hidden: everyGestaoPage };
    expect(canAccessSection('Diretor de gestão', 'gestao', overrides)).toBe(false);
    expect(canAccessSection('Diretor de gestão', 'gestao', NO_PAGE_OVERRIDES)).toBe(true);
  });

  it('a entrada da seção vai para a primeira página visível quando a de entrada some', () => {
    const gestao = SECTIONS.find((section) => section.id === 'gestao')!;
    const entry = sectionEntryRoute('Diretor de risco e compliance', gestao);
    expect(entry).toBe('/gestao/auditoria');
  });

  it('lista as seções visíveis com a rota de entrada, e os ids escondidos', () => {
    const sections = visibleSections('Operações');
    expect(sections.map((section) => section.id)).not.toContain('oportunidades');
    expect(sections.map((section) => section.id)).toContain('operacao');
    expect(hiddenPageIds('Operações')).toContain('novos-ativos');
  });
});

describe('canDo com o acesso do pedido', () => {
  it('usa o que o servidor carregou e cai no padrão quando ele não sabe', () => {
    registerCapabilityResolver((_role, capability) =>
      capability === 'lancar_boleta' ? true : undefined
    );
    expect(canDo('Trader', 'lancar_boleta')).toBe(true);
    expect(canDo('Trader', 'enviar_arquivo')).toBe(false);
    expect(canDo('Operações', 'enviar_arquivo')).toBe(true);
    registerCapabilityResolver(null);
    expect(canDo('Trader', 'lancar_boleta')).toBe(false);
  });
});
