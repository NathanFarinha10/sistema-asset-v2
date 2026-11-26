import { describe, expect, it } from 'vitest';

import { parseSidebarPreference } from '@/shared/lib/useSidebarCollapsed';
import { initialsOf } from '@/shared/utils/initials';

describe('iniciais do usuário', () => {
  it('primeira letra do primeiro e do último nome, em maiúsculas', () => {
    expect(initialsOf('Maria da Silva')).toBe('MS');
    expect(initialsOf('nathan cardoso farinha')).toBe('NF');
    expect(initialsOf('Ágata Ômega')).toBe('ÁÔ');
  });

  it('uma palavra dá uma letra; vazio ou sem letra dá "?"', () => {
    expect(initialsOf('Desenvolvimento')).toBe('D');
    expect(initialsOf('   ')).toBe('?');
    expect(initialsOf('123 456')).toBe('?');
  });

  it('ignora pontuação solta entre os nomes', () => {
    expect(initialsOf('Ana - Souza')).toBe('AS');
  });
});

describe('preferência da barra lateral', () => {
  it('abre recolhida por padrão; só "expanded" a abre', () => {
    expect(parseSidebarPreference(null)).toBe(true);
    expect(parseSidebarPreference('collapsed')).toBe(true);
    expect(parseSidebarPreference('lixo')).toBe(true);
    expect(parseSidebarPreference('expanded')).toBe(false);
  });
});
