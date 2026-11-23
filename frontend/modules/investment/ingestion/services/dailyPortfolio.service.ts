import { z } from 'zod';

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
  z.object({ tipo: z.literal('incluir'), instrumento: z.string(), motivo: z.string() }),
  z.object({
    tipo: z.literal('saldo'),
    campo: z.enum(['valorreceber', 'valorpagar', 'quantidade']),
    valor: z.number(),
    motivo: z.string(),
  }),
]);
const review = z.object({
  id: z.string(),
  arquivo: z.string(),
  versao: z.string(),
  base: z.string().nullable(),
  publicado_em: z.string().nullable(),
  pedido: z.object({ id: z.string(), status: z.string(), nota: z.string().nullable() }).nullable(),
  xml: portfolio,
  paralela: z
    .object({
      netAssets: z.number(),
      quotaValue: nullableNumber,
      quotas: z.number(),
      cash: z.number(),
      missingPrices: z.array(z.string()),
    })
    .nullable(),
  divergencias: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      unit: z.string(),
      book: nullableNumber,
      administrator: nullableNumber,
      difference: nullableNumber,
      kind: z.string(),
    })
  ),
  sem_identificacao: z.array(z.string()),
  inclusoes: z.array(line),
  consolidado: portfolio.nullable(),
  ajustes: z.array(adjustment),
});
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
    })
  ),
});

export type DailyReview = z.infer<typeof review>;
export type DailySnapshot = z.infer<typeof portfolio>;
export type DailyAdjustment = z.infer<typeof adjustment>;
export type DailySubmission = { ajustes: DailyAdjustment[]; motivo: string; versao: string };

export async function loadDailyQueue() {
  return queue.parse(await apiFetch(`${base}/classes`));
}

export async function loadDailyReview(key: string) {
  const [classe, data] = key.split('|');
  const query = new URLSearchParams({ classe, data });
  return z.object({ revisao: review.nullable() }).parse(await apiFetch(`${base}/review?${query}`))
    .revisao;
}

export async function uploadDailyXml(classe: string, data: string, file: File) {
  const body = new FormData();
  body.set('arquivo', file);
  await apiFetch(`${base}/xml?${new URLSearchParams({ classe, data })}`, { method: 'POST', body });
}

export async function validateDailyPortfolio(id: string, input: DailySubmission) {
  return z.object({ consolidado: portfolio }).parse(
    await apiFetch(`${base}/reviews/${id}/preview`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  ).consolidado;
}

/** Cancela o pedido de aprovação pendente e devolve a carteira para a revisão. */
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

export async function submitDailyPortfolio(id: string, input: DailySubmission) {
  return z.object({ pedido_id: z.string() }).parse(
    await apiFetch(`${base}/reviews/${id}/approval`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  ).pedido_id;
}
