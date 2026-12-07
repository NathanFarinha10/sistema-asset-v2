import { z } from 'zod';

/** Respostas de `/task/approvals`, validadas na borda. */

export const approvalSchema = z.object({
  id: z.string(),
  tipo: z.string(),
  tipo_nome: z.string(),
  assunto: z.string(),
  onde_ver: z.string().nullable(),
  fundo_nome: z.string().nullable(),
  antes: z.unknown().nullable(),
  depois: z.unknown().nullable(),
  motivo: z.string(),
  situacao: z.enum(['pendente', 'aprovado', 'devolvido', 'cancelado']),
  pedido_por: z.string().nullable(),
  designado_a: z.string().nullable(),
  meu: z.boolean(),
  pedido_em: z.string(),
  decidido_por: z.string().nullable(),
  decidido_em: z.string().nullable(),
  observacao: z.string().nullable(),
  pode: z.object({
    aprovar: z.boolean(),
    devolver: z.boolean(),
    cancelar: z.boolean(),
    porque_nao: z.string().nullable(),
  }),
});
export type Approval = z.infer<typeof approvalSchema>;

export const approvalListSchema = z.object({
  pendentes: z.number(),
  pedidos: z.array(approvalSchema),
});
export type ApprovalList = z.infer<typeof approvalListSchema>;

export type ApprovalView = 'pendentes' | 'meus' | 'decididos';
export type ApprovalDecision = 'aprovar' | 'devolver' | 'cancelar';

/** O "antes" do estorno: os lançamentos que serão anulados. */
export const reversalBeforeSchema = z.object({
  lancamentos: z.array(
    z.object({
      id: z.string(),
      tipo: z.string(),
      data_operacao: z.string(),
      descricao: z.string(),
    })
  ),
});
export const effectSchema = z.object({ efeito: z.string() });

/** O "antes" genérico: pares de rótulo e valor (a união de cadastros, por exemplo). */
export const itemsBeforeSchema = z.object({
  itens: z.array(z.object({ rotulo: z.string(), valor: z.string() })),
});
