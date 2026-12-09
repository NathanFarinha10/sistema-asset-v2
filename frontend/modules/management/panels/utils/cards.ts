/**
 * Os parâmetros que cada cartão pede (o espelho de `CARD_PARAMS` da API, só para montar o
 * formulário; quem confere é a API) e os padrões de um cartão novo.
 */

export type ParamKind =
  'gestora' | 'comparacao' | 'serie_diaria' | 'serie' | 'periodo' | 'indicador';

export const CARD_FIELDS: Record<string, ParamKind[]> = {
  aum_bruto: ['gestora'],
  aum_variacao: ['gestora', 'comparacao'],
  receita_gestao_estimada: ['gestora'],
  captacao_liquida_estimada: ['gestora'],
  variacao_cota: ['gestora'],
  exposicao_por_classe_ativo: [],
  fechamento_do_dia: [],
  cota_oficial_vs_gerencial: [],
  taxa_diaria_anualizada: ['serie_diaria'],
  acumulado_indice: ['serie', 'periodo'],
  focus_mediana: ['indicador'],
  curva_ettj: [],
};

export const PARAM_OPTIONS: Record<Exclude<ParamKind, 'gestora' | 'serie'>, [string, string][]> = {
  comparacao: [
    ['dias_30', 'Em 30 dias'],
    ['fim_do_ano', 'Desde o fim do ano'],
    ['meses_12', 'Em 12 meses'],
  ],
  serie_diaria: [
    ['CDI', 'CDI'],
    ['SELIC', 'Selic diária'],
  ],
  periodo: [
    ['doze_meses', '12 meses'],
    ['no_ano', 'No ano'],
  ],
  indicador: [
    ['IPCA', 'IPCA'],
    ['Selic', 'Selic'],
    ['PIB Total', 'PIB'],
    ['Câmbio', 'Câmbio'],
    ['IGP-M', 'IGP-M'],
  ],
};

const PARAM_NAME: Record<ParamKind, string> = {
  gestora: 'gestora',
  comparacao: 'comparacao',
  serie_diaria: 'serie',
  serie: 'serie',
  periodo: 'periodo',
  indicador: 'indicador',
};

export const paramName = (kind: ParamKind) => PARAM_NAME[kind];

/** Os parâmetros de um cartão novo: o primeiro valor de cada lista; a gestora fica em branco. */
export function defaultParams(metric: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const kind of CARD_FIELDS[metric] ?? []) {
    if (kind === 'gestora') continue;
    if (kind === 'serie') params.serie = 'IPCA';
    else params[PARAM_NAME[kind]] = PARAM_OPTIONS[kind][0][0];
  }
  return params;
}

/** Os parâmetros que vão para a API: tira o vazio (gestora "todas"). */
export const cleanParams = (params: Record<string, string>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== ''));

/** Move um item da lista para cima (-1) ou para baixo (+1). */
export function move<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
