import { z } from 'zod';

/**
 * A gestora no Cadastro (`/registration/managers`), no que a aba Cadastro da página da gestora
 * mostra. A ficha completa e a edição moram em Cadastro › Gestoras.
 */
const registryItemSchema = z.object({
  id: z.string(),
  nome: z.string(),
  cnpj: z.string().nullable(),
  razao_social: z.string().nullable(),
  situacao: z.string(),
  categoria_cvm: z.string().nullable(),
  codigo_cvm: z.string().nullable(),
  codigo_anbima: z.string().nullable(),
  diretor_gestao: z.string().nullable(),
  fundos: z.number(),
  classes_ativas: z.number(),
  pendencias: z.array(z.string()),
});
export type ManagerRegistryItem = z.infer<typeof registryItemSchema>;

export const managerRegistryResponseSchema = z.object({ gestoras: z.array(registryItemSchema) });
