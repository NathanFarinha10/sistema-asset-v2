import { z } from 'zod';

import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { FichaField } from '../schemas/prospect.schemas';
import type { FichaInput } from '../services/prospect.service';

import { parseAmount } from './pipelineView';

/**
 * Novos Ativos na tela (funções puras): o ativo aberto na URL (o quadro é um só), a ficha de cada
 * classe de ativo entre o formulário e a API, e os critérios que dependem do que se digita ao mover.
 */

export interface ProspectState {
  prospectId: string | null;
}

/** Só o `ativo` conta: um `?esteira=` de link antigo é ignorado. */
export function parseProspectState(params: Pick<URLSearchParams, 'get'>): ProspectState {
  const id = z.uuid().safeParse(params.get('ativo'));
  return { prospectId: id.success ? id.data : null };
}

export function withProspectState(
  current: URLSearchParams,
  change: Partial<ProspectState>
): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete('esteira');
  if (change.prospectId !== undefined) {
    if (change.prospectId) next.set('ativo', change.prospectId);
    else next.delete('ativo');
  }
  return next;
}

/** O tom da etiqueta de cada resultado de parecer (desfavorável é terracota, nunca vermelho). */
export const VERDICT_TONES: Record<string, 'neutral' | 'gold' | 'overdue'> = {
  favoravel: 'neutral',
  favoravel_com_ressalvas: 'gold',
  desfavoravel: 'overdue',
};

const NUMERIC = new Set(['integer', 'decimal', 'percent', 'money']);

/** O texto do formulário de cada campo da ficha, a partir do que está guardado. */
export function fichaToForm(
  fields: FichaField[],
  ficha: Record<string, string | number | boolean>
): Record<string, string> {
  const form: Record<string, string> = {};
  for (const f of fields) {
    const value = ficha[f.chave];
    form[f.chave] =
      value === undefined
        ? ''
        : typeof value === 'boolean'
          ? value
            ? 'sim'
            : 'nao'
          : NUMERIC.has(f.tipo)
            ? String(value).replace('.', ',')
            : String(value);
  }
  return form;
}

/**
 * Da ficha digitada ao que a API recebe. Ao criar, só vão os campos preenchidos; ao editar, o
 * campo em branco vai como `null` e limpa o valor que estava guardado.
 */
export function fichaFromForm(
  fields: FichaField[],
  form: Record<string, string>,
  mode: 'create' | 'edit'
): FichaInput {
  const out: FichaInput = {};
  for (const f of fields) {
    const text = (form[f.chave] ?? '').trim();
    if (!text) {
      if (mode === 'edit') out[f.chave] = null;
      continue;
    }
    if (NUMERIC.has(f.tipo)) {
      const n = parseAmount(text);
      if (n === null) throw new Error(`${f.nome}: digite um número.`);
      out[f.chave] = n;
    } else if (f.tipo === 'boolean') {
      out[f.chave] = text === 'sim';
    } else {
      out[f.chave] = text;
    }
  }
  return out;
}

/** O valor de um campo da ficha como se lê na tela; vazio quando não foi preenchido. */
export function fichaDisplay(
  field: FichaField,
  value: string | number | boolean | undefined
): string | null {
  if (value === undefined) return null;
  switch (field.tipo) {
    case 'boolean':
      return value === true ? 'Sim' : 'Não';
    case 'enum':
      return field.opcoes?.find((o) => o.id === value)?.nome ?? String(value);
    case 'date':
      return formatDate(String(value));
    case 'money':
      return formatCurrency(Number(value));
    case 'percent':
      return `${Number(value).toLocaleString('pt-BR')}%`;
    case 'integer':
    case 'decimal':
      return Number(value).toLocaleString('pt-BR');
    default:
      return String(value);
  }
}

/**
 * Os critérios da etapa escolhida. A recomendação se digita ao mover, então ela entra pelo que
 * está escrito no formulário.
 */
export function prospectPendingCriteria(
  criteria: { etapa: string; itens: { id: string; nome: string; cumprido: boolean }[] }[],
  stage: string,
  won: string,
  recommendation: string
) {
  const items = criteria.find((c) => c.etapa === stage)?.itens ?? [];
  if (stage !== won) return items;
  return [
    ...items,
    {
      id: 'recomendacao',
      nome: 'Recomendação escrita',
      cumprido: recommendation.trim().length >= 3,
    },
  ];
}
