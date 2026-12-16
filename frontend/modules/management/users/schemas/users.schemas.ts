import { z } from 'zod';

/** Respostas de `/users` e `/permissions` (HighSDK), validadas na borda. */

export const USER_STATUSES = ['ACTIVE', 'INACTIVE', 'BLOCKED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

const userSchema = z.object({
  id: z.string(),
  nome: z.string(),
  email: z.string(),
  status: z.string(),
  ultimo_login: z.string().nullable(),
  criado_em: z.string(),
  permissoes: z.array(z.string()),
  areas: z.array(z.string()),
  /** Enxerga todas as gestoras (acesso explícito), além das de que é membro. */
  todas_as_gestoras: z.boolean(),
  /** As gestoras de que é membro hoje (a participação do Admin › Organização). */
  gestoras: z.array(z.object({ id: z.string(), nome: z.string() })),
});
export type UserView = z.infer<typeof userSchema>;

export const userListResponseSchema = z.object({
  usuarios: z.array(userSchema),
  paginacao: z.object({
    pagina: z.number(),
    por_pagina: z.number(),
    total: z.number(),
    total_paginas: z.number(),
  }),
});
export type UserList = z.infer<typeof userListResponseSchema>;

export const userResponseSchema = z.object({ usuario: userSchema });

export const permissionListResponseSchema = z.object({
  permissoes: z.array(
    z.object({ id: z.string(), nome: z.string(), descricao: z.string().nullable() })
  ),
});
export type PermissionView = z.infer<typeof permissionListResponseSchema>['permissoes'][number];

/** O convite: nome, e-mail e ao menos uma atribuição. */
export const inviteFormSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome'),
  email: z.email('Informe um e-mail válido'),
  permissoes_ids: z.array(z.string()).min(1, 'Escolha ao menos uma atribuição'),
});
export type InviteForm = z.input<typeof inviteFormSchema>;
