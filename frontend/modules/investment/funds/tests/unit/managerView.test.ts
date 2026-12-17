import { describe, expect, it } from 'vitest';

import {
  defaultManagerSubTab,
  isManagerKey,
  isManagerSubTab,
  isManagerTab,
  MANAGER_TAB_LABELS,
  managerShare,
  managerSubTabs,
  tabsOfManager,
} from '../../utils/managerView';

const managers = [
  { chave: '11111111000191', nome: 'A', cnpj: '11111111000191', fundos: 2, aum: 300, por_nome: [] },
  { chave: '22222222000191', nome: 'B', cnpj: '22222222000191', fundos: 1, aum: 100, por_nome: [] },
];

describe('chave da gestora', () => {
  it('aceita o CNPJ de 14 dígitos e "nao_informada"', () => {
    expect(isManagerKey('11111111000191')).toBe(true);
    expect(isManagerKey('nao_informada')).toBe(true);
    expect(isManagerKey('1111')).toBe(false);
    expect(isManagerKey('11.111.111/0001-91')).toBe(false);
  });
});

describe('abas da gestora', () => {
  it('só existem as abas com conteúdo', () => {
    expect(isManagerTab('panorama')).toBe(true);
    expect(isManagerTab('governanca')).toBe(true);
    expect(isManagerTab('risco')).toBe(false);
  });

  it('a gestora não informada não tem aba de documentos nem de cadastro', () => {
    expect(tabsOfManager('11111111000191')).toEqual([
      'panorama',
      'carteira',
      'governanca',
      'cadastro',
    ]);
    expect(tabsOfManager('nao_informada')).toEqual(['panorama', 'carteira']);
  });
});

describe('nomes das abas', () => {
  it('a Carteira são os Fundos Geridos; a Governança leva o nome do modelo de abas', () => {
    expect(MANAGER_TAB_LABELS.carteira).toBe('Fundos Geridos');
    expect(MANAGER_TAB_LABELS.governanca).toBeUndefined();
  });
});

describe('sub-abas da gestora', () => {
  it('a Governança tem a Agenda e o Histórico, e abre na Agenda', () => {
    expect(managerSubTabs('governanca')).toEqual(['agenda', 'historico']);
    expect(defaultManagerSubTab('governanca')).toBe('agenda');
    expect(isManagerSubTab('governanca', 'historico')).toBe(true);
    expect(isManagerSubTab('governanca', 'documentos')).toBe(false);
  });

  it('as outras abas não têm sub-abas', () => {
    expect(managerSubTabs('panorama')).toEqual([]);
    expect(defaultManagerSubTab('carteira')).toBeUndefined();
    expect(isManagerSubTab('cadastro', 'agenda')).toBe(false);
    expect(isManagerSubTab('governanca', undefined)).toBe(false);
  });
});

describe('fatia no AUM Total', () => {
  it('é o AUM da gestora sobre o das gestoras da resposta', () => {
    expect(managerShare(managers, '11111111000191')).toBe(75);
    expect(managerShare(managers, '22222222000191')).toBe(25);
  });

  it('é nula sem a gestora ou sem AUM', () => {
    expect(managerShare(managers, '33333333000191')).toBeNull();
    expect(managerShare([], '11111111000191')).toBeNull();
  });
});
