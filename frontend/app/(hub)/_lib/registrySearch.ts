import { z } from 'zod';

import { entityHref } from '@/shared/config/navigation';
import { apiFetch } from '@/shared/lib/api';
import type { SearchItem } from '@/shared/utils/search';

/**
 * A busca global nos dados do Cadastro (Ctrl+K): gestoras, fundos, ativos, CCIs e emissores, pelo
 * parâmetro `busca` que cada lista da API já tem. Cada consulta é independente: a que falha (sem
 * permissão, fora do ar) some, e as outras seguem. A permissão é a da própria API, então ninguém
 * encontra o que não pode abrir. Vive na casca (`app/`) porque junta módulos de domínios diferentes.
 */

const PER_GROUP = 6;

const funds = z.object({
  fundos: z.array(z.object({ id: z.string(), nome: z.string(), cnpj: z.string() })),
});
const instruments = z.object({
  instrumentos: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      categoria: z.string(),
      identificadores: z.array(z.object({ valor: z.string() })).default([]),
    })
  ),
});
const issuers = z.object({
  emissores: z.array(z.object({ id: z.string(), nome: z.string().nullable(), cnpj: z.string() })),
});
const managers = z.object({
  gestoras: z.array(z.object({ id: z.string(), nome: z.string(), cnpj: z.string().nullable() })),
});

const query = (text: string, extra: Record<string, string> = {}) =>
  new URLSearchParams({ busca: text, ...extra }).toString();

const fundsOf = async (text: string): Promise<SearchItem[]> => {
  const body = funds.parse(await apiFetch<unknown>(`/registration/funds?${query(text)}`));
  return body.fundos.slice(0, PER_GROUP).map((fund) => ({
    id: `fundo-${fund.id}`,
    label: fund.nome,
    group: 'Fundos',
    href: entityHref({ entityType: 'fundo', id: fund.id }),
    keywords: fund.cnpj,
  }));
};

const instrumentsOf = async (text: string): Promise<SearchItem[]> => {
  const body = instruments.parse(
    await apiFetch<unknown>(
      `/registration/instruments?${query(text, { por_pagina: String(PER_GROUP) })}`
    )
  );
  // Abre a ficha do Cadastro, que existe para todo instrumento; a página de CCIs só existe para
  // a que já tem dado da servicer, e a busca não sabe qual é.
  return body.instrumentos.map((item) => ({
    id: `instrumento-${item.id}`,
    label: item.nome,
    group: item.categoria === 'cci' ? 'CCIs' : 'Ativos',
    href: `/cadastro/instrumentos?instrumento=${item.id}`,
    keywords: item.identificadores[0]?.valor,
  }));
};

const issuersOf = async (text: string): Promise<SearchItem[]> => {
  const body = issuers.parse(await apiFetch<unknown>(`/registration/issuers?${query(text)}`));
  return body.emissores.slice(0, PER_GROUP).map((issuer) => ({
    id: `emissor-${issuer.id}`,
    label: issuer.nome ?? issuer.cnpj,
    group: 'Emissores',
    href: `/cadastro/emissores?emissor=${issuer.id}`,
    keywords: issuer.cnpj,
  }));
};

const managersOf = async (text: string): Promise<SearchItem[]> => {
  const body = managers.parse(await apiFetch<unknown>(`/registration/managers?${query(text)}`));
  return body.gestoras.slice(0, PER_GROUP).map((manager) => ({
    id: `gestora-${manager.id}`,
    label: manager.nome,
    group: 'Gestoras',
    href: `/cadastro/gestoras?gestora=${manager.id}`,
    keywords: manager.cnpj ?? undefined,
  }));
};

/** Os resultados dos quatro grupos, na ordem fixa; o que falhar fica de fora. */
export async function searchRegistry(text: string): Promise<SearchItem[]> {
  const term = text.trim();
  if (term.length < 2) return [];
  const settled = await Promise.allSettled([
    managersOf(term),
    fundsOf(term),
    instrumentsOf(term),
    issuersOf(term),
  ]);
  return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
}
