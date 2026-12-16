import { z } from 'zod';

import { isValidArea } from '@shared/domain/areas';

export const userStatusSchema = z.enum(['ACTIVE', 'INACTIVE', 'BLOCKED']);

export const createUserBodySchema = z.object({
  nome: z.string().trim().min(1, 'O nome é obrigatório'),
  email: z.email('Informe um e-mail válido'),
  telefone: z
    .string()
    .regex(/^\d+$/, 'O telefone deve conter apenas dígitos, sem máscara ou caracteres especiais')
    .optional(),
  permissoes_ids: z
    .array(z.uuid('Cada id de permissão deve ser um UUID válido'))
    .min(1, 'Informe pelo menos uma permissão'),
});

export const userIdParamsSchema = z.object({
  id: z.uuid('Informe um id de usuário válido'),
});

export const userPermissionParamsSchema = z.object({
  id: z.uuid('Informe um id de usuário válido'),
  permissionId: z.uuid('Informe um id de permissão válido'),
});

export const userAreaParamsSchema = z.object({
  id: z.uuid('Informe um id de usuário válido'),
  areaSlug: z
    .string()
    .trim()
    .min(1, 'Informe o slug da área')
    .refine(isValidArea, { message: 'Área inválida' }),
});

export const listUsersQuerySchema = z.object({
  pagina: z.coerce
    .number({ message: 'A página deve ser um número inteiro' })
    .int('A página deve ser um número inteiro')
    .min(1, 'A página deve ser maior ou igual a 1')
    .default(1),
  por_pagina: z.coerce
    .number({ message: 'A quantidade por página deve ser um número inteiro' })
    .int('A quantidade por página deve ser um número inteiro')
    .min(1, 'A quantidade por página deve ser maior ou igual a 1')
    .max(100, 'A quantidade por página deve ser menor ou igual a 100')
    .default(20),
  id: z.uuid('O filtro id deve ser um UUID válido').optional(),
  nome: z.string().trim().min(1, 'O filtro nome não pode ser vazio').optional(),
  email: z.string().trim().min(1, 'O filtro email não pode ser vazio').optional(),
  status: userStatusSchema.optional(),
});

export const updateUserBodySchema = z
  .object({
    nome: z.string().trim().min(1, 'O nome não pode ser vazio').optional(),
    email: z.email('Informe um e-mail válido').optional(),
    telefone: z
      .string()
      .regex(/^\d+$/, 'O telefone deve conter apenas dígitos, sem máscara ou caracteres especiais')
      .nullable()
      .optional(),
    status: userStatusSchema.optional(),
    /** Acesso a todas as gestoras, além das de que a pessoa é membro. */
    todas_as_gestoras: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.nome !== undefined ||
      data.email !== undefined ||
      data.telefone !== undefined ||
      data.status !== undefined ||
      data.todas_as_gestoras !== undefined,
    {
      message: 'Informe pelo menos um campo para atualizar',
    },
  );

export type CreateUserBody = z.infer<typeof createUserBodySchema>;
export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UserPermissionParams = z.infer<typeof userPermissionParamsSchema>;
export type UserAreaParams = z.infer<typeof userAreaParamsSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;
export type UserStatusName = z.infer<typeof userStatusSchema>;
