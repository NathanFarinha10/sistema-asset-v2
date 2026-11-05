import { describe, expect, it } from 'vitest';

import { inviteFormSchema } from '../../schemas/users.schemas';
import { parseUsersState, toUsersApiQuery, withUsersState } from '../../utils/usersQuery';

const ID = '2c0ad88a-4709-4b78-a57f-e43fdb317eba';

describe('estado de Usuários e acessos na URL', () => {
  it('lê busca, situação, usuário aberto e convite; valor inválido é ignorado', () => {
    expect(
      parseUsersState(new URLSearchParams(`busca=nathan&situacao=BLOCKED&usuario=${ID}&convidar=1`))
    ).toEqual({ search: 'nathan', status: 'BLOCKED', userId: ID, inviting: true });
    expect(parseUsersState(new URLSearchParams('situacao=x&usuario=1'))).toEqual({
      search: '',
      status: 'todos',
      userId: null,
      inviting: false,
    });
  });

  it('mudar o estado preserva o contexto e limpa o que voltou ao padrão', () => {
    const next = withUsersState(new URLSearchParams('data=2026-11-05&situacao=ACTIVE'), {
      status: 'todos',
      userId: ID,
    });
    expect(next.toString()).toBe(`data=2026-11-05&usuario=${ID}`);
  });

  it('a busca com @ vai como e-mail; sem @, como nome', () => {
    const base = { status: 'todos' as const, userId: null, inviting: false };
    expect(toUsersApiQuery({ ...base, search: 'a@highpar.com.br' }).get('email')).toBe(
      'a@highpar.com.br'
    );
    expect(toUsersApiQuery({ ...base, search: 'Ana', status: 'ACTIVE' }).toString()).toBe(
      'por_pagina=100&nome=Ana&status=ACTIVE'
    );
  });
});

describe('convite', () => {
  it('exige e-mail válido e ao menos um papel; telefone vazio não vai', () => {
    const ok = inviteFormSchema.safeParse({
      nome: 'Ana',
      email: 'ana@highpar.com.br',
      telefone: '',
      permissoes_ids: ['p1'],
    });
    expect(ok.success && ok.data.telefone).toBeUndefined();
    const bad = inviteFormSchema.safeParse({
      nome: 'Ana',
      email: 'ana',
      telefone: '11 9999',
      permissoes_ids: [],
    });
    expect(bad.success).toBe(false);
  });
});
