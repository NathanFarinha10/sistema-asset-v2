import { z } from 'zod';

/**
 * Oportunidades › Relações com Investidores (`/opportunity/investor-relations`): os cadastros de
 * Parceiros e de Investidores, a prospecção (o funil) e o painel. A tela só mostra o que a API
 * calcula (ADR 0008).
 */

const named = z.object({ id: z.string(), nome: z.string() });
const tag = z.object({ id: z.string(), nome: z.string().nullable() });
const person = z.object({ id: z.string(), nome: z.string().nullable() });

export const optionsSchema = z.object({
  etapas: z.array(named.extend({ coluna: z.boolean() })),
  sucesso: z.string(),
  perda: z.string(),
  status: z.array(named),
  tipos_player: z.array(named),
  instituicoes: z.array(named),
  areas: z.array(named),
  classificacoes: z.array(named),
  tipos_interacao: z.array(named),
  cadastros: z.array(named),
  situacoes: z.array(named),
  usuarios: z.array(named),
});
export type RelationOptions = z.infer<typeof optionsSchema>;

export const PARTY_STATUS = ['aberto', 'ganho', 'perdido'] as const;
export type PartyStatus = (typeof PARTY_STATUS)[number];

/** Os dois cadastros: Investidores (tipo investidor) e Parceiros (os demais tipos). */
export const REGISTRIES = ['investidores', 'parceiros'] as const;
export type Registry = (typeof REGISTRIES)[number];
export const RELATIONSHIP_STATUS = ['ativo', 'inativo'] as const;
export type RelationshipStatus = (typeof RELATIONSHIP_STATUS)[number];

const partyItem = z.object({
  id: z.uuid(),
  nome: z.string(),
  documento: z.string().nullable(),
  tipo_player: z.string(),
  tipo_player_nome: z.string().nullable(),
  instituicoes: z.array(tag),
  areas: z.array(tag),
  classificacao: z.string().nullable(),
  classificacao_nome: z.string().nullable(),
  /** Nula = entrou direto no cadastro, sem passar pelo funil. */
  etapa: z.string().nullable(),
  etapa_nome: z.string().nullable(),
  status: z.enum(PARTY_STATUS).nullable(),
  /** Em qual cadastro está; nulo enquanto é só prospecção. */
  cadastro: z.enum(REGISTRIES).nullable(),
  no_cadastro_desde: z.string().nullable(),
  situacao: z.enum(RELATIONSHIP_STATUS).nullable(),
  situacao_nome: z.string().nullable(),
  motivo_inativacao: z.string().nullable(),
  contatos: z.number(),
  responsavel: person.nullable(),
  ultima_interacao: z.string().nullable(),
  motivo_perda: z.string().nullable(),
  atualizado_em: z.string(),
});
export type PartyItem = z.infer<typeof partyItem>;

export const partyListSchema = z.object({ relacoes: z.array(partyItem) });

const contact = z.object({
  id: z.uuid(),
  nome: z.string(),
  cargo: z.string().nullable(),
  email: z.string().nullable(),
  telefone: z.string().nullable(),
  principal: z.boolean(),
  observacoes: z.string().nullable(),
  encerrado_em: z.string().nullable(),
});
export type PartyContact = z.infer<typeof contact>;

const interaction = z.object({
  id: z.uuid(),
  tipo: z.string(),
  tipo_nome: z.string().nullable(),
  resumo: z.string(),
  contato: person.nullable(),
  em: z.string(),
  por: z.string().nullable(),
});
export type PartyInteraction = z.infer<typeof interaction>;

export const partyDetailSchema = z.object({
  relacao: z.object({
    id: z.uuid(),
    nome: z.string(),
    documento: z.string().nullable(),
    pessoa: person.nullable(),
    tipo_player: z.string(),
    tipo_player_nome: z.string().nullable(),
    instituicoes: z.array(tag),
    areas: z.array(tag),
    classificacao: z.string().nullable(),
    classificacao_nome: z.string().nullable(),
    origem: z.string().nullable(),
    site: z.string().nullable(),
    cidade: z.string().nullable(),
    etapa: z.string().nullable(),
    etapa_nome: z.string().nullable(),
    status: z.enum(PARTY_STATUS).nullable(),
    encerrada: z.boolean(),
    cadastro: z.enum(REGISTRIES).nullable(),
    no_cadastro_desde: z.string().nullable(),
    situacao: z.enum(RELATIONSHIP_STATUS).nullable(),
    situacao_nome: z.string().nullable(),
    motivo_inativacao: z.string().nullable(),
    motivo_perda: z.string().nullable(),
    observacoes: z.string().nullable(),
    responsavel: person.nullable(),
    criado_em: z.string(),
    fechado_em: z.string().nullable(),
    contatos: z.array(contact),
    interacoes: z.array(interaction),
    historico: z.array(
      z.object({
        de: z.string().nullable(),
        de_nome: z.string().nullable(),
        para: z.string(),
        para_nome: z.string(),
        nota: z.string().nullable(),
        por: z.string().nullable(),
        em: z.string(),
      })
    ),
  }),
});
export type PartyDetail = z.infer<typeof partyDetailSchema>['relacao'];

const count = z.object({
  id: z.string(),
  nome: z.string().nullable(),
  quantidade: z.number(),
  /** A participação na soma da distribuição, de 0 a 100, vinda pronta da API. */
  pct: z.number(),
});

export const dashboardSchema = z.object({
  metodologia: z.string(),
  cadastradas: z.number(),
  em_prospeccao: z.object({ quantidade: z.number() }),
  fechadas: z.number(),
  perdidas: z.number(),
  por_etapa: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      quantidade: z.number(),
      pct: z.number(),
    })
  ),
  conversao_pct: z.number().nullable(),
  encerradas_12m: z.object({ fechadas: z.number(), perdidas: z.number() }),
  ciclo_medio_dias: z.number().nullable(),
  novas_30d: z.number(),
  interacoes_30d: z.number(),
  cadastros: z.object({
    investidores: z.object({ ativos: z.number(), inativos: z.number() }),
    parceiros: z.object({ ativos: z.number(), inativos: z.number() }),
  }),
  paradas: z.object({
    quantidade: z.number(),
    relacoes: z.array(
      z.object({
        id: z.uuid(),
        nome: z.string(),
        etapa_nome: z.string(),
        responsavel: z.string().nullable(),
        ultima_interacao: z.string().nullable(),
      })
    ),
  }),
  por_tipo_player: z.array(count),
  por_instituicao: z.array(count),
  por_area: z.array(count),
  por_classificacao: z.array(count),
});
export type RelationDashboard = z.infer<typeof dashboardSchema>;

export const partySearchSchema = z.object({
  relacoes: z.array(
    z.object({
      id: z.uuid(),
      nome: z.string(),
      tipo_player: z.string(),
      documento: z.string().nullable(),
    })
  ),
});

export const peopleSchema = z.object({
  pessoas: z.array(z.object({ id: z.uuid(), nome: z.string(), documento: z.string().nullable() })),
});
