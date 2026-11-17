import { describe, expect, it } from 'vitest';

import { draftFromStructuring } from '../../utils/structuringDraft';

describe('Novo fundo a partir da estruturação', () => {
  it('leva o nome, a taxa de gestão e os prestadores; o primeiro de cada papel vale', () => {
    const draft = draftFromStructuring({
      id: 'e1',
      name: 'FIDC Alfa',
      fundId: null,
      managementFee: 1.5,
      participants: [
        { role: 'administrador', name: 'Adm A', document: '11222333000181' },
        { role: 'administrador', name: 'Adm B', document: '99888777000166' },
        { role: 'assessor_juridico', name: 'Escritório X', document: '12345678000190' },
        { role: 'distribuidor', name: 'Fulano', document: '12345678901' },
      ],
    });
    expect(draft).toEqual({
      structuringId: 'e1',
      name: 'FIDC Alfa',
      managementFee: 1.5,
      providers: {
        administrador: { cnpj: '11222333000181', name: 'Adm A' },
        // CPF não é CNPJ: o nome vai, o documento não.
        distribuidor: { cnpj: null, name: 'Fulano' },
      },
    });
  });
});
