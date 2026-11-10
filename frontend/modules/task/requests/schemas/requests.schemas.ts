import { z } from 'zod';

/** Respostas de `/task/requests`, validadas na borda. */

const option = z.object({ codigo: z.string(), nome: z.string() });

export const requestOptionsSchema = z.object({
  fundos: z.array(z.object({ id: z.string(), nome: z.string() })),
  solicitantes: z.array(option),
  canais: z.array(option),
  areas: z.array(z.object({ area: z.string(), nome: z.string() })),
});
export type RequestOptions = z.infer<typeof requestOptionsSchema>;

export const requestSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  descricao: z.string().nullable(),
  solicitante_tipo_nome: z.string(),
  solicitante_nome: z.string(),
  canal_nome: z.string(),
  fundo_nome: z.string().nullable(),
  recebida_em: z.string(),
  prazo: z.string().nullable(),
  atrasada: z.boolean(),
  situacao: z.enum(['nova', 'triada', 'em_atendimento', 'atendida', 'recusada']),
  situacao_nome: z.string(),
  area: z.string().nullable(),
  area_nome: z.string().nullable(),
  tarefa: z
    .object({
      id: z.string(),
      situacao: z.string().nullable(),
      fechada: z.boolean(),
      responsavel: z.string().nullable(),
    })
    .nullable(),
  resposta: z.string().nullable(),
  registrada_por: z.string().nullable(),
  encerrada_por: z.string().nullable(),
  encerrada_em: z.string().nullable(),
});
export type ServiceRequest = z.infer<typeof requestSchema>;

export const requestListSchema = z.object({
  hoje: z.string(),
  solicitacoes: z.array(requestSchema),
});

export type RequestView = 'abertas' | 'encerradas';

/** O formulário da nova solicitação. */
export const newRequestSchema = z.object({
  titulo: z.string().trim().min(3, 'Diga o que foi pedido'),
  descricao: z.string().trim(),
  solicitante_tipo: z.string().min(1, 'Escolha quem pediu'),
  solicitante_nome: z.string().trim(),
  canal: z.string().min(1, 'Escolha o canal'),
  fundo_id: z.string(),
  recebida_em: z.string(),
  prazo: z.string(),
});
export type NewRequestForm = z.infer<typeof newRequestSchema>;
