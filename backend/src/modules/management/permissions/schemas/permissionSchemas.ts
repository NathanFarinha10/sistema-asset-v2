import { z } from 'zod';

export const permissionIdParamsSchema = z.object({
  id: z.uuid('Informe um id válido'),
});

export const createPermissionBodySchema = z.object({
  nome: z.string().trim().min(1, 'O nome é obrigatório'),
  descricao: z.string().trim().min(1, 'A descrição não pode ser vazia').optional(),
});

export const updatePermissionBodySchema = z
  .object({
    nome: z.string().trim().min(1, 'O nome é obrigatório').optional(),
    descricao: z.string().trim().min(1, 'A descrição não pode ser vazia').nullable().optional(),
  })
  .refine((value) => value.nome !== undefined || value.descricao !== undefined, {
    message: 'Informe ao menos um campo para atualizar',
  });

export type CreatePermissionBody = z.infer<typeof createPermissionBodySchema>;
export type UpdatePermissionBody = z.infer<typeof updatePermissionBodySchema>;
export type PermissionIdParams = z.infer<typeof permissionIdParamsSchema>;
