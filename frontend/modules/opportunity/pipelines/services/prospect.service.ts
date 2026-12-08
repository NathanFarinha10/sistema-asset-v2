import { apiFetch } from '@/shared/lib/api';

import {
  instrumentSearchSchema,
  prospectDetailSchema,
  prospectListSchema,
  tracksSchema,
  type ProspectDetail,
  type ProspectList,
  type Track,
  type TrackOption,
} from '../schemas/prospect.schemas';

const BASE = '/opportunity/pipelines/prospects';

const get = (path: string, fallbackError: string) =>
  apiFetch<unknown>(`${BASE}${path}`, { fallbackError });
const send = <T>(method: string, path: string, body: unknown, fallbackError: string) =>
  apiFetch<T>(`${BASE}${path}`, { method, body: JSON.stringify(body), fallbackError });

export async function getTracks(): Promise<TrackOption[]> {
  return tracksSchema.parse(await get('/tracks', 'Não foi possível carregar as esteiras.'))
    .esteiras;
}

/** O quadro único: todos os tipos de ativo juntos, em colunas comuns. */
export async function listProspects(): Promise<ProspectList> {
  return prospectListSchema.parse(await get('', 'Não foi possível carregar os ativos.'));
}

export async function getProspect(id: string): Promise<ProspectDetail> {
  return prospectDetailSchema.parse(await get(`/${id}`, 'Não foi possível carregar o ativo.'))
    .ativo;
}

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
}

export async function createProspect(track: Track, input: ProspectInput): Promise<string> {
  const body = await send<{ id: string }>(
    'POST',
    '',
    { esteira: track, ...input },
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

export async function updateCheck(
  id: string,
  situacao: 'pendente' | 'feito' | 'nao_se_aplica',
  nota?: string
) {
  await send(
    'POST',
    `/checks/${id}`,
    { situacao, ...(nota?.trim() ? { nota: nota.trim() } : {}) },
    'Não foi possível salvar o item.'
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
