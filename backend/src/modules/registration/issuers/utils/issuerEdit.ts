/**
 * A escrita manual de Cadastro › Emissores e grupos (ADR 0005; pacote cadastro-mestre,
 * "Emissores e grupos": do sistema anterior só vieram os 15 CNPJs; nome, grupo, setor e rating
 * nascem aqui). Funções puras.
 */

// `type`, e não `interface`, para caber no JSON do Prisma.
export type FieldSource = { fonte: string; autor: string | null; em: string };

/** Os campos de uma versão do emissor. */
export interface IssuerFields {
  name: string | null;
  nameSource: string | null;
  houseFundId: string | null;
  groupId: string | null;
  sectorNodeId: string | null;
  publicRating: string | null;
  ratingAgency: string | null;
  /** AAAA-MM-DD. */
  ratingDate: string | null;
}

/** O que a pessoa manda mudar: ausente não muda; nulo limpa. */
export interface IssuerPatch {
  name?: string | null;
  groupId?: string | null;
  sectorNodeId?: string | null;
  publicRating?: string | null;
  ratingAgency?: string | null;
  ratingDate?: string | null;
}

type Editable = keyof IssuerPatch;

const CONTRACT_NAME: Record<Editable, string> = {
  name: 'nome',
  groupId: 'grupo_id',
  sectorNodeId: 'setor_id',
  publicRating: 'rating_publico',
  ratingAgency: 'rating_agencia',
  ratingDate: 'rating_data',
};

export type IssuerEdit =
  | {
      ok: true;
      changed: string[];
      fields: IssuerFields;
      fieldSources: Record<string, FieldSource>;
      /** O emissor ganhou nome nesta edição (fecha a pendência "Emissor sem nome"). */
      named: boolean;
    }
  | { ok: false; code: string; message: string };

/**
 * Aplica a edição sobre a versão vigente. Só o campo alterado muda de fonte. O rating é um
 * conjunto: a nota pede a agência e a data, e limpar a nota limpa as duas.
 */
export function applyIssuerEdit(
  current: IssuerFields,
  currentSources: Record<string, FieldSource>,
  patch: IssuerPatch,
  by: { author: string | null; at: Date },
): IssuerEdit {
  const fields: IssuerFields = { ...current };
  const changedKeys: Editable[] = [];
  const set = <K extends Editable>(key: K, value: IssuerFields[K] | undefined) => {
    if (value === undefined || value === current[key]) return;
    fields[key] = value;
    changedKeys.push(key);
  };
  set('name', patch.name);
  set('groupId', patch.groupId);
  set('sectorNodeId', patch.sectorNodeId);
  set('publicRating', patch.publicRating);
  set('ratingAgency', patch.ratingAgency);
  set('ratingDate', patch.ratingDate);

  if (fields.publicRating === null) {
    // Sem nota não há agência nem data a guardar.
    for (const key of ['ratingAgency', 'ratingDate'] as const) {
      if (fields[key] !== null) {
        fields[key] = null;
        if (!changedKeys.includes(key)) changedKeys.push(key);
      }
    }
  } else if (!fields.ratingAgency || !fields.ratingDate) {
    return {
      ok: false,
      code: 'RATING_INCOMPLETO',
      message: 'O rating público pede a agência e a data em que foi atribuído.',
    };
  }
  if (current.name && fields.name === null) {
    return {
      ok: false,
      code: 'NOME_OBRIGATORIO',
      message: 'O emissor que já tem nome não volta a ficar sem nome.',
    };
  }

  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = { ...currentSources };
  for (const key of changedKeys) fieldSources[key] = manual;
  if (changedKeys.includes('name')) fields.nameSource = 'manual';
  return {
    ok: true,
    changed: changedKeys.map((key) => CONTRACT_NAME[key]),
    fields,
    fieldSources,
    named: !current.name && Boolean(fields.name),
  };
}

export const EMPTY_ISSUER: IssuerFields = {
  name: null,
  nameSource: null,
  houseFundId: null,
  groupId: null,
  sectorNodeId: null,
  publicRating: null,
  ratingAgency: null,
  ratingDate: null,
};
