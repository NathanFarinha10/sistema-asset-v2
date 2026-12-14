import { z } from 'zod';

import type { PickerOption } from '@/shared/components/ui/SearchPicker';
import { apiFetch } from '@/shared/lib/api';

const base = '/investment/ingestion/daily';
const nullableNumber = z.number().nullable();
const check = z.object({
  id: z.string(),
  label: z.string(),
  expected: z.number(),
  actual: z.number(),
  diff: z.number(),
  ok: z.boolean(),
  severity: z.enum(['erro', 'aviso']),
});
const line = z.object({
  ordem: z.number(),
  nome: z.string(),
  instrumento: z.string().nullable(),
  valor: z.number(),
  quantidade: nullableNumber,
  preco: nullableNumber,
});
const portfolio = z.object({
  pl: z.number(),
  cota: nullableNumber,
  cotas: z.number(),
  a_receber: nullableNumber,
  a_pagar: nullableNumber,
  linhas: z.array(line),
  verificacoes: z.array(check),
});
const adjustment = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('linha'),
    ordem: z.number(),
    valor: z.number(),
    quantidade: nullableNumber,
    preco: nullableNumber,
    motivo: z.string(),
  }),
  z.object({ tipo: z.literal('retirar'), ordem: z.number(), motivo: z.string() }),
  z.object({
    tipo: z.literal('novo'),
    instrumento: z.string(),
    quantidade: z.number(),
    preco: z.number(),
    valor: z.number(),
    motivo: z.string(),
  }),
  z.object({
    tipo: z.literal('saldo'),
    campo: z.enum(['valorreceber', 'valorpagar', 'quantidade']),
    valor: z.number(),
    motivo: z.string(),
  }),
]);

/** O demonstrativo da consolidação: o resultado do motor, que a tela só lê (ADR 0008). */
const statement = z.object({
  versao: z.string(),
  data: z.string(),
  data_anterior: z.string().nullable(),
  leitura: z.array(z.string()),
  balanco: z.array(
    z.object({
      id: z.string(),
      rotulo: z.string(),
      tipo: z.enum(['item', 'subtotal', 'total', 'check']),
      unidade: z.enum(['valor', 'cotas', 'cota']),
      anterior: nullableNumber,
      atual: z.number(),
      variacao: nullableNumber,
      peso: nullableNumber,
    })
  ),
  ponte: z
    .object({
      pl_anterior: z.number(),
      resultado: z.number(),
      captacao_liquida: z.number(),
      diferenca: z.number(),
      pl_atual: z.number(),
      rentabilidade: nullableNumber,
      variacao_da_cota: z.number(),
      variacao_das_cotas: z.number(),
    })
    .nullable(),
  contas: z.array(
    z.object({
      id: z.string(),
      rotulo: z.string(),
      anterior: z.number(),
      atual: z.number(),
      variacao: z.number(),
    })
  ),
  composicao: z.array(
    z.object({
      bloco: z.string(),
      rotulo: z.string(),
      valor: z.number(),
      peso: nullableNumber,
      peso_anterior: nullableNumber,
    })
  ),
  posicoes: z.array(
    z.object({
      chave: z.string(),
      nome: z.string(),
      bloco: z.string(),
      identificado: z.boolean(),
      situacao: z.enum(['nova', 'encerrada', 'quantidade', 'preco', 'saldo', 'igual']),
      quantidade_anterior: nullableNumber,
      preco_anterior: nullableNumber,
      valor_anterior: z.number(),
      quantidade: nullableNumber,
      preco: nullableNumber,
      valor: z.number(),
      efeito_quantidade: z.number(),
      efeito_preco: z.number(),
      efeito_outros: z.number(),
      variacao: z.number(),
      peso: nullableNumber,
    })
  ),
  provisoes: z.object({
    credito: z.number(),
    debito: z.number(),
    quantidade: z.number(),
    itens: z.array(
      z.object({
        codigo: z.string().nullable(),
        sentido: z.enum(['C', 'D']).nullable(),
        data: z.string().nullable(),
        valor: nullableNumber,
      })
    ),
  }),
});

/** A leitura de movimentações: o que a quantidade dos ativos sugere e as boletas do período. */
const eventKind = z.enum([
  'vencimento',
  'amortizacao',
  'bonificacao',
  'grupamento',
  'desdobramento',
  'outro',
]);
/**
 * As carteiras publicadas antes dos eventos tipados guardaram a decisão `ajuste`, sem tipo nem
 * detalhes: ela é lida como um evento ainda sem tipo.
 */
const movementDecision = z.object({
  tipo: z
    .enum(['movimentacao', 'evento', 'ajuste'])
    .transform((value) => (value === 'ajuste' ? ('evento' as const) : value)),
  boleta_id: z.string().nullable(),
  registrar_boleta: z.boolean(),
  nota: z.string().nullable(),
  evento: eventKind.nullable().default(null),
  fator: nullableNumber.default(null),
  valor: nullableNumber.default(null),
});
const movementSuggestion = z.object({
  chave: z.string(),
  nome: z.string(),
  bloco: z.string(),
  instrumento: z.string().nullable(),
  situacao: z.enum(['nova', 'encerrada', 'quantidade']),
  sentido: z.enum(['compra', 'venda']),
  quantidade_anterior: z.number(),
  quantidade: z.number(),
  quantidade_movimentada: z.number(),
  preco: nullableNumber,
  valor_estimado: nullableNumber,
  boletas: z.array(z.string()),
  decisao: movementDecision.nullable(),
});
const movementBoleta = z.object({
  id: z.string(),
  tipo: z.enum(['compra', 'venda']),
  data: z.iso.date(),
  instrumento: z.string(),
  ativo: z.string().nullable(),
  quantidade: z.number(),
  preco: z.number(),
  descricao: z.string(),
  situacao: z.enum(['confere', 'quantidade_diferente', 'sem_movimentacao']),
});
const movements = z.object({
  sugestoes: z.array(movementSuggestion),
  boletas: z.array(movementBoleta),
});

const review = z.object({
  id: z.string(),
  data: z.iso.date(),
  arquivo: z.string(),
  origem: z.object({
    tipo: z.enum(['xml', 'manual', 'historico']),
    data_xml: z.string().nullable(),
  }),
  versao: z.string(),
  base: z.string().nullable(),
  publicado_em: z.string().nullable(),
  /** Carteira do lote histórico publicada sem fechar: espera o ajuste e a nova publicação. */
  ajustavel: z.boolean(),
  pedido: z.object({ id: z.string(), status: z.string(), nota: z.string().nullable() }).nullable(),
  xml: portfolio,
  movimentacoes: movements,
  consolidado: portfolio.nullable(),
  ajustes: z.array(adjustment),
  demonstrativo: statement,
});
const situation = z.enum(['publicada', 'em_revisao']);
const queue = z.object({
  hoje: z.iso.date(),
  classes: z.array(
    z.object({
      id: z.string(),
      classe: z.string(),
      fundo_id: z.string(),
      fundo: z.string(),
      ultima_publicada: z.iso.date().nullable(),
      pendentes: z.array(z.iso.date()),
      recentes: z.array(z.object({ data: z.iso.date(), situacao: situation })),
    })
  ),
});
/** O que o XML diz de si antes de qualquer coisa ser guardada. */
const xmlReading = z.object({
  arquivo: z.string(),
  carteiras: z.array(
    z.object({
      data: z.iso.date(),
      nome: z.string(),
      pl: z.number(),
      cota: nullableNumber,
      cotas: z.number(),
      linhas: z.number(),
      pronta: z.boolean(),
      data_futura: z.boolean(),
      fecha: z.boolean(),
      problemas: z.array(z.string()),
      situacao: situation.nullable(),
    })
  ),
});
const historicalResult = z.object({
  arquivo: z.string(),
  resultados: z.array(
    z.object({
      data: z.iso.date(),
      situacao: z.enum(['publicada', 'ignorada', 'recusada']),
      mensagem: z.string(),
      pl: nullableNumber,
      cota: nullableNumber,
      fecha: z.boolean(),
    })
  ),
});
const instrumentSearch = z.object({
  instrumentos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      categoria: z.string(),
      identificadores: z.array(z.object({ tipo: z.string(), valor: z.string() })),
    })
  ),
});

export type DailyReview = z.infer<typeof review>;
export type DailySnapshot = z.infer<typeof portfolio>;
export type DailyAdjustment = z.infer<typeof adjustment>;
export type DailyStatement = z.infer<typeof statement>;
export type DailyQueueClass = z.infer<typeof queue>['classes'][number];
export type DailyXmlReading = z.infer<typeof xmlReading>;
export type DailyHistoricalResult = z.infer<typeof historicalResult>['resultados'][number];
export type DailyMovements = z.infer<typeof movements>;
export type DailyMovementSuggestion = z.infer<typeof movementSuggestion>;
export type DailyMovementBoleta = z.infer<typeof movementBoleta>;
/** A decisão do analista sobre uma movimentação sugerida (vai junto da validação e da publicação). */
export type DailyEventKind = z.infer<typeof eventKind>;
export type DailyMovementDecision = {
  chave: string;
  decisao: 'movimentacao' | 'evento';
  boleta_id?: string;
  registrar_boleta?: boolean;
  preco?: number;
  /** Só no evento: qual foi e os detalhes de cada tipo. */
  evento?: DailyEventKind;
  fator?: number;
  valor?: number;
  nota?: string;
};
export type DailySubmission = {
  ajustes: DailyAdjustment[];
  movimentacoes?: DailyMovementDecision[];
  motivo?: string;
  versao: string;
};
export type DailyValidation = Awaited<ReturnType<typeof validateDailyPortfolio>>;

export async function loadDailyQueue() {
  return queue.parse(await apiFetch(`${base}/classes`));
}

export async function loadDailyReview(key: string) {
  const [classe, data] = key.split('|');
  const query = new URLSearchParams({ classe, data });
  return z.object({ revisao: review.nullable() }).parse(await apiFetch(`${base}/review?${query}`))
    .revisao;
}

const fileBody = (file: File) => {
  const body = new FormData();
  body.set('arquivo', file);
  return body;
};

/** Lê a data (e o resto) que o próprio XML traz, sem guardar nada. */
export async function readDailyXml(classe: string, file: File) {
  return xmlReading.parse(
    await apiFetch(`${base}/xml/read?${new URLSearchParams({ classe })}`, {
      method: 'POST',
      body: fileBody(file),
    })
  );
}

/**
 * Guarda o XML para revisão na data confirmada. Na carteira manual, `dataXml` diz qual carteira do
 * arquivo vale quando ele traz mais de uma.
 */
export async function uploadDailyXml(
  classe: string,
  data: string,
  file: File,
  options: { manual?: boolean; dataXml?: string } = {}
) {
  const query = new URLSearchParams({ classe, data, modo: options.manual ? 'manual' : 'xml' });
  if (options.dataXml) query.set('data_xml', options.dataXml);
  return z
    .object({ id: z.string(), data: z.iso.date() })
    .parse(await apiFetch(`${base}/xml?${query}`, { method: 'POST', body: fileBody(file) }));
}

/** Lote histórico: um arquivo por chamada, publicado como o XML traz, sem ajustes. */
export async function uploadHistoricalXml(classe: string, file: File) {
  return historicalResult.parse(
    await apiFetch(`${base}/historical?${new URLSearchParams({ classe })}`, {
      method: 'POST',
      body: fileBody(file),
    })
  );
}

export async function validateDailyPortfolio(id: string, input: DailySubmission) {
  return z
    .object({ consolidado: portfolio, demonstrativo: statement, movimentacoes: movements })
    .parse(
      await apiFetch(`${base}/reviews/${id}/preview`, {
        method: 'POST',
        body: JSON.stringify(input),
      })
    );
}

/** Cancela o pedido de aprovação pendente (fluxo antigo) e devolve a carteira para a revisão. */
export async function returnDailyToReview(id: string, motivo: string) {
  return z.object({ voltou: z.boolean() }).parse(
    await apiFetch(`${base}/reviews/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ motivo }),
    })
  ).voltou;
}

/** Anula o upload e a carteira. Publicada, a anulação vira um pedido de aprovação. */
export async function voidDailyReview(id: string, motivo: string) {
  return z.object({ anulada: z.boolean(), pedido_id: z.string().nullable() }).parse(
    await apiFetch(`${base}/reviews/${id}/void`, {
      method: 'POST',
      body: JSON.stringify({ motivo }),
    })
  );
}

/** Publica a carteira consolidada no histórico oficial; quem revisa é quem publica. */
export async function publishDailyPortfolio(id: string, input: DailySubmission) {
  return z.object({ carteira_id: z.string() }).parse(
    await apiFetch(`${base}/reviews/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  ).carteira_id;
}

/** Busca ativos do cadastro para incluir à mão na carteira manual. */
export async function searchDailyInstruments(term: string): Promise<PickerOption[]> {
  const query = new URLSearchParams({ busca: term, por_pagina: '20' });
  const body = instrumentSearch.parse(
    await apiFetch(`/registration/instruments?${query.toString()}`, {
      fallbackError: 'Não foi possível buscar os ativos.',
    })
  );
  return body.instrumentos.map((item) => ({
    id: item.id,
    label: item.nome,
    detail:
      item.identificadores
        .filter((identifier) => identifier.tipo !== 'rotulo_fonte')
        .map((identifier) => identifier.valor)
        .slice(0, 2)
        .join(' · ') || item.categoria,
  }));
}
