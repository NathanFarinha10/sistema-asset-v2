import { z } from 'zod';

/** Respostas de `/management/access`, validadas na borda. */

export const policySchema = z.object({
  papeis: z.array(z.object({ nome: z.string(), descricao: z.string(), travado: z.boolean() })),
  capacidades: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      padrao: z.array(z.string()),
      atual: z.array(z.string()),
    })
  ),
  paginas: z.array(z.object({ papel: z.string(), pagina_id: z.string(), visivel: z.boolean() })),
});
export type AccessPolicy = z.infer<typeof policySchema>;

const exceptionSchema = z.object({
  concedida: z.boolean(),
  motivo: z.string(),
  por: z.string().nullable(),
  em: z.string(),
});
export type CapabilityException = z.infer<typeof exceptionSchema>;

export const personAccessSchema = z.object({
  pessoa: z.object({
    id: z.string(),
    nome: z.string(),
    email: z.string(),
    papeis: z.array(z.string()),
  }),
  capacidades: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      pelo_papel: z.boolean(),
      excecao: exceptionSchema.nullable(),
      efetiva: z.boolean(),
    })
  ),
});
export type PersonAccess = z.infer<typeof personAccessSchema>;

/** O que se digita para abrir uma exceção por pessoa. */
export const exceptionFormSchema = z.object({
  capacidade: z.string().min(1, 'Escolha a capacidade'),
  concedida: z.boolean(),
  motivo: z.string().trim().min(3, 'Diga o motivo, em poucas palavras').max(300),
});
export type ExceptionForm = z.infer<typeof exceptionFormSchema>;
