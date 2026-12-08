import { apiFetch } from '@/shared/lib/api';

import {
  classesSchema,
  instrumentSearchSchema,
  prospectDetailSchema,
  prospectListSchema,
  type AssetClass,
  type ProspectClasses,
  type ProspectDetail,
  type ProspectList,
} from '../schemas/prospect.schemas';

const BASE = '/opportunity/pipelines/prospects';

const get = (path: string, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, { fallbackError });
const send = <T>(method: string, path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, { method, body: JSON.stringify(body), fallbackError });

/** As classes de ativo (com a ficha de cada uma), as etapas do fluxo e os resultados de parecer. */
export async function getClasses(): Promise<ProspectClasses> {
  return classesSchema.parse(
    await get('/classes', 'Não foi possível carregar as classes de ativo.')
  );
}

/** O quadro único: todas as classes de ativo juntas, nas etapas do fluxo. */
export async function listProspects(): Promise<ProspectList> {
  return prospectListSchema.parse(await get('', 'Não foi possível carregar os ativos.'));
}

export async function getProspect(id: string): Promise<ProspectDetail> {
  return prospectDetailSchema.parse(await get(`/${id}`, 'Não foi possível carregar o ativo.'))
    .ativo;
}

export type FichaInput = Record<string, string | number | boolean | null>;

export interface ProspectInput {
  titulo: string;
  categoria: string;
  contraparte: string | null;
  contraparte_cnpj: string | null;
  codigo: string | null;
  indexador: string | null;
  taxa: number | null;
  vencimento: string | null;
  valor: number | null;
  responsavel_id: string | null;
  observacoes: string | null;
  ficha: FichaInput;
}

export async function createProspect(
  assetClass: AssetClass,
  input: ProspectInput
): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '',
    { classe: assetClass, ...input },
    'Não foi possível criar o ativo.'
  );
  return body.id;
}

export async function updateProspect(
  id: string,
  input: Partial<ProspectInput> & { instrumento_id?: string | null }
) {
  await send('PATCH', `/${id}`, input, 'Não foi possível salvar o ativo.');
}

export async function moveProspect(
  id: string,
  input: { etapa: string; motivo: string; recomendacao: string; nota: string }
) {
  const text = (value: string) => (value.trim() ? value.trim() : undefined);
  await send(
    'POST',
    `/${id}/stage`,
    {
      etapa: input.etapa,
      motivo: text(input.motivo),
      recomendacao: text(input.recomendacao),
      nota: text(input.nota),
    },
    'Não foi possível mudar a etapa.'
  );
}

/** O parecer de uma etapa de análise: o resultado e o texto de quem analisou. */
export async function addOpinion(
  id: string,
  input: { etapa: string; resultado: string; texto: string }
) {
  await send('POST', `/${id}/opinions`, input, 'Não foi possível registrar o parecer.');
}

/** Atribui o ativo a uma pessoa ou fila; o novo responsável ganha uma atividade. */
export async function assignProspect(
  id: string,
  input: { userId: string | null; queue: string | null; note: string }
) {
  await send(
    'POST',
    `/${id}/assign`,
    {
      responsavel_id: input.userId ?? undefined,
      responsavel_fila: input.queue ?? undefined,
      nota: input.note.trim() ? input.note.trim() : undefined,
    },
    'Não foi possível atribuir o ativo.'
  );
}

/** Instrumentos do Cadastro, para ligar o ativo a um que já existe. */
export async function searchInstruments(term: string) {
  const body = instrumentSearchSchema.parse(
    await get(
      `/instruments?busca=${encodeURIComponent(term)}`,
      'Não foi possível buscar instrumentos.'
    )
  );
  return body.instrumentos.map((i) => ({ id: i.id, label: i.nome, detail: i.categoria }));
}
