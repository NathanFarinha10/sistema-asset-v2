import { z } from 'zod';

/**
 * O rascunho do "Novo instrumento" a partir da linha sem par de uma carteira
 * (`GET /registration/instruments/draft`). A pendência "Papel do arquivo sem cadastro" abre o
 * formulário com ele.
 */
export const lineDraftResponseSchema = z.object({
  rascunho: z.object({
    nome: z.string(),
    categoria: z.string(),
    emissor_cnpj: z.string().nullable(),
    identificadores: z.array(
      z.object({ tipo: z.string(), valor: z.string(), fonte: z.string().nullable() })
    ),
    isin_descartado: z.string().nullable(),
  }),
  origem: z.object({
    carteira_id: z.string(),
    linha: z.number(),
    fundo: z.string().nullable(),
    data_carteira: z.string(),
    fonte: z.string(),
    bloco: z.string(),
    descricao: z.string(),
    codigo: z.string().nullable(),
    isin: z.string().nullable(),
    vencimento: z.string().nullable(),
    indexador: z.string().nullable(),
    valor: z.number(),
    ja_casada: z.boolean(),
  }),
});
export type LineDraft = z.infer<typeof lineDraftResponseSchema>;

/** Os parâmetros da URL que a pendência leva: a carteira, a linha e a própria pendência. */
const urlSchema = z.object({
  novo_da_carteira: z.uuid(),
  linha: z.coerce.number().int().min(1),
  pendencia: z.uuid().nullable(),
});
export type LineDraftParams = z.infer<typeof urlSchema>;

/** Valor inválido na URL é ignorado (nunca erro na tela): sem os três, não há rascunho. */
export function parseLineDraftParams(params: URLSearchParams): LineDraftParams | null {
  const parsed = urlSchema.safeParse({
    novo_da_carteira: params.get('novo_da_carteira'),
    linha: params.get('linha'),
    pendencia: params.get('pendencia'),
  });
  return parsed.success ? parsed.data : null;
}

export const LINE_DRAFT_PARAMS = ['novo_da_carteira', 'linha', 'pendencia'] as const;

/**
 * O rascunho do "Novo instrumento" a partir de um ativo em análise de Oportunidades › Novos
 * Ativos (`GET /registration/instruments/draft-from-prospect`). O instrumento criado volta
 * ligado ao ativo.
 */
export const prospectDraftSchema = z.object({
  ativo_id: z.string(),
  nome: z.string(),
  categoria: z.string().nullable(),
  mesa: z.string().nullable(),
  emissor_cnpj: z.string().nullable(),
  identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
});
export type ProspectDraft = z.infer<typeof prospectDraftSchema>;

/** `?novo_do_ativo=`: o id do ativo em análise; valor inválido é ignorado. */
export function parseProspectDraftParam(params: Pick<URLSearchParams, 'get'>): string | null {
  const parsed = z.uuid().safeParse(params.get('novo_do_ativo'));
  return parsed.success ? parsed.data : null;
}
