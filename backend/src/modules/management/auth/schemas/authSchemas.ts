import { z } from 'zod';

export const loginBodySchema = z.object({
  email: z.email('Informe um e-mail válido'),
  senha: z.string().min(1, 'A senha é obrigatória'),
});

export const forgotPasswordBodySchema = z.object({
  email: z.email('Informe um e-mail válido'),
});

export const resetPasswordBodySchema = z.object({
  email: z.email('Informe um e-mail válido'),
  codigo: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'O código deve conter 6 dígitos'),
  nova_senha: z.string().min(8, 'A senha deve ter no mínimo 8 caracteres'),
});

export type LoginBody = z.infer<typeof loginBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
