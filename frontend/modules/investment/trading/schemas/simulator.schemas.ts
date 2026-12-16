import { z } from 'zod';

/** Simulador de operações (`/investment/trading/simulator`): respostas e corpos, na borda. */

const optionalText = z
  .string()
  .nullish()
  .transform((value) => value ?? null);
const optionalNumber = z
  .number()
  .nullish()
  .transform((value) => value ?? null);

/* ------------------------------------ contexto ------------------------------------ */

export const simulatorContextSchema = z.object({
  contexto: z.object({
    fundo_id: z.string(),
    fundo: z.string(),
    classe_id: z.string(),
    classe: z.string(),
    base: z
      .object({
        carteira_id: z.string(),
        data: z.string(),
        pl: z.number().nullable(),
        fonte: z.string().nullable(),
      })
      .nullable(),
    base_da_regra: z.string(),
    perfil: z.string().nullable(),
    ativos_da_carteira: z.array(
      z.object({
        instrumento_id: z.string(),
        nome: z.string(),
        segmento: z.string().nullable(),
        valor: z.number(),
      })
    ),
    instrumentos: z.array(
      z.object({
        id: z.string(),
        nome: z.string(),
        categoria: z.string().nullable(),
        segmento: z.string().nullable(),
      })
    ),
    segmentos: z.array(z.object({ id: z.string(), nome: z.string() })),
  }),
});
export type SimulatorContext = z.infer<typeof simulatorContextSchema>['contexto'];

/* ------------------------------------ corpo ------------------------------------ */

export const simulatedOperationSchema = z
  .object({
    lado: z.enum(['compra', 'venda']),
    instrumento_id: z.string().min(1).nullable(),
    descricao: z.string().trim().max(200).nullable(),
    segmento: z.string().nullable(),
    emissor_cnpj: z
      .string()
      .regex(/^\d{14}$/, 'O CNPJ do emissor tem 14 dígitos')
      .nullable(),
    indexador: z.string().trim().max(40).nullable(),
    valor: z.number().positive('O valor tem de ser positivo').nullable(),
    quantidade: z.number().positive('A quantidade tem de ser positiva').nullable(),
    preco: z.number().positive('O preço tem de ser positivo').nullable(),
    taxa: z.number().min(0, 'A taxa não pode ser negativa').nullable(),
    vencimento: z.string().nullable(),
    prazo_liquidez_dias: z
      .number()
      .int('O prazo de liquidez é em dias inteiros')
      .min(0, 'O prazo de liquidez não pode ser negativo')
      .nullable(),
  })
  .superRefine((operation, ctx) => {
    if (operation.lado === 'venda' && !operation.instrumento_id) {
      ctx.addIssue({ code: 'custom', message: 'Escolha o ativo da carteira a vender' });
    }
    if (operation.lado === 'compra' && !operation.instrumento_id) {
      if (!operation.descricao) {
        ctx.addIssue({ code: 'custom', message: 'Escolha um instrumento ou descreva o ativo' });
      }
      if (!operation.segmento) {
        ctx.addIssue({ code: 'custom', message: 'Escolha o segmento do ativo livre' });
      }
    }
    const hasQuantityAndPrice = operation.quantidade !== null && operation.preco !== null;
    if (operation.valor === null && !hasQuantityAndPrice) {
      ctx.addIssue({ code: 'custom', message: 'Informe o valor, ou a quantidade e o preço' });
    }
  });
export type SimulatedOperation = z.infer<typeof simulatedOperationSchema>;

export const simulatedFlowSchema = z.object({
  tipo: z.enum(['captacao', 'resgate']),
  valor: z.number({ message: 'Informe o valor' }).positive('O valor tem de ser positivo'),
  /** Sem data, o resgate conta como dentro do prazo de resgate do fundo. */
  data: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a data no formato AAAA-MM-DD')
    .nullable(),
});
export type SimulatedFlow = z.infer<typeof simulatedFlowSchema>;

export const simulationBodySchema = z
  .object({
    classe_id: z.string().min(1, 'Escolha a subclasse'),
    data: z.string().nullable(),
    operacoes: z.array(simulatedOperationSchema).max(50, 'No máximo 50 operações'),
    fluxos: z.array(simulatedFlowSchema).max(20, 'No máximo 20 fluxos'),
  })
  .refine((body) => body.operacoes.length + body.fluxos.length > 0, {
    message: 'Inclua ao menos uma operação ou um fluxo',
    path: ['operacoes'],
  });
export type SimulationBody = z.infer<typeof simulationBodySchema>;

export const scenarioBodySchema = z.object({
  classe_id: z.string().min(1),
  nome: z.string().trim().min(3, 'O nome tem de ter ao menos 3 letras').max(120),
  nota: z.string().trim().max(500, 'A nota passa de 500 caracteres').nullable(),
  operacoes: z.array(simulatedOperationSchema).max(50),
  fluxos: z.array(simulatedFlowSchema).max(20),
});
export type ScenarioBody = z.infer<typeof scenarioBodySchema>;

/* ------------------------------------ resultado ------------------------------------ */

const coverageSideSchema = z.object({
  situacao: z.string(),
  exigido: optionalNumber,
  liquidavel: optionalNumber,
  razao: optionalNumber,
});

export const simulationResultSchema = z.object({
  simulacao: z.object({
    versao: z.string(),
    base: z.object({
      classe_id: z.string(),
      carteira_id: z.string(),
      data: z.string(),
      pl: z.number().nullable(),
    }),
    pl_antes: z.number().nullable(),
    pl_depois: z.number().nullable(),
    impacto_no_caixa: z.number().nullable(),
    veredito: z.object({
      situacao: z.enum(['enquadrada', 'com_alertas', 'desenquadrada']),
      bloqueantes: z.number(),
      alertas: z.number(),
    }),
    metricas: z.array(
      z.object({
        rotulo: z.string(),
        unidade: z.enum(['pp', '%', 'anos']),
        antes: z.number().nullable(),
        depois: z.number().nullable(),
      })
    ),
    enquadramento: z.array(
      z.object({
        regra_id: z.string(),
        nome: z.string(),
        fonte: z.string(),
        fonte_nome: z.string(),
        modelo: z.boolean(),
        severidade: z.string(),
        direcao: z.string(),
        limite: z.number(),
        antes: optionalNumber,
        depois: optionalNumber,
        ok_antes: z.boolean().nullish(),
        ok_depois: z.boolean().nullish(),
        novo_rompimento: z.boolean(),
        curada: z.boolean(),
      })
    ),
    liquidez: z.object({
      curva: z.array(
        z.object({
          prazo_dias: z.number(),
          pct_antes: z.number().nullable(),
          pct_depois: z.number().nullable(),
        })
      ),
      cobertura: z.object({ antes: coverageSideSchema, depois: coverageSideSchema }).nullish(),
      nota: optionalText,
    }),
    risco: z.object({
      hhi_emissor: z
        .object({ antes: z.number().nullable(), depois: z.number().nullable() })
        .nullish(),
      stress: z.array(
        z.object({
          cenario_id: z.string(),
          cenario: z.string(),
          antes: z.number().nullable(),
          depois: z.number().nullable(),
          antes_pct_pl: z.number().nullable(),
          depois_pct_pl: z.number().nullable(),
        })
      ),
      nota: optionalText,
    }),
    alertas: z.array(
      z.object({
        id: z.string(),
        nivel: z.enum(['bloqueante', 'alerta', 'info']),
        mensagem: z.string(),
      })
    ),
    avisos: z.array(z.object({ tipo: z.string(), texto: z.string() })),
  }),
});
export type Simulation = z.infer<typeof simulationResultSchema>['simulacao'];

/* ------------------------------------ cenários ------------------------------------ */

const storedOperationSchema = z.object({
  lado: z.enum(['compra', 'venda']),
  instrumento_id: optionalText,
  descricao: optionalText,
  segmento: optionalText,
  emissor_cnpj: optionalText,
  indexador: optionalText,
  valor: optionalNumber,
  quantidade: optionalNumber,
  preco: optionalNumber,
  taxa: optionalNumber,
  vencimento: optionalText,
  prazo_liquidez_dias: optionalNumber,
});

export const scenarioSchema = z.object({
  id: z.string(),
  nome: z.string(),
  nota: optionalText,
  fundo_id: z.string(),
  fundo: z.string(),
  classe_id: z.string(),
  classe: z.string(),
  operacoes: z.array(storedOperationSchema),
  fluxos: z.array(simulatedFlowSchema),
  criado_por: optionalText,
  criado_em: z.string(),
  atualizado_por: optionalText,
  atualizado_em: optionalText,
});
export type Scenario = z.infer<typeof scenarioSchema>;

export const scenarioListSchema = z.object({ cenarios: z.array(scenarioSchema) });
export const scenarioIdSchema = z.object({ cenario_id: z.string() });
