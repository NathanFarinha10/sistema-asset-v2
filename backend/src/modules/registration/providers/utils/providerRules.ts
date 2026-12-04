import { isValidCnpj } from '@shared/domain/cnpj';
import { validityState, type ValidityState } from '@shared/domain/validity';
import { normalizeText } from '@shared/utils/normalizeText';

/**
 * Cadastro › Prestadores (4/12/2026): quem presta serviço aos fundos da casa. O prestador se
 * identifica pelo CNPJ (ADR 0005). Quem ele atende vem dos fundos; aqui vivem a ficha cadastral, os
 * contatos, os contratos e os documentos. Funções puras, sem banco.
 */

export const PROVIDER_STATUSES = ['ativo', 'suspenso', 'encerrado'] as const;
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number];

/** As funções que a ficha do fundo tem em campo próprio (a gestora fica em Gestoras). */
export const FIXED_ROLES = [
  'administrador',
  'custodiante',
  'auditor',
  'escriturador',
  'distribuidor',
  'agencia_rating',
] as const;
export type FixedRole = (typeof FIXED_ROLES)[number];

/** O que se escolhe ao registrar um contrato: uma função fixa ou "outro", com o cargo digitado. */
export const CONTRACT_ROLES = [...FIXED_ROLES, 'outro'] as const;
export type ContractRoleChoice = (typeof CONTRACT_ROLES)[number];

export const OTHER_ROLE_MAX = 80;

type Refusal = { ok: false; code: string; message: string };
const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

export type RoleResolution = { ok: true; role: string } | Refusal;

/**
 * A função que se grava: o código, ou, em "outro", o texto digitado (de 2 a 80 caracteres, que não
 * se confunda com um código).
 */
export function resolveContractRole(
  choice: ContractRoleChoice,
  other: string | null,
): RoleResolution {
  if (choice !== 'outro') return { ok: true, role: choice };
  const text = (other ?? '').trim().replace(/\s+/g, ' ');
  if (text.length < 2) return refuse('FUNCAO_OUTRA_VAZIA', 'Digite o que o prestador faz.');
  if (text.length > OTHER_ROLE_MAX) {
    return refuse('FUNCAO_OUTRA_LONGA', `A função tem no máximo ${OTHER_ROLE_MAX} caracteres.`);
  }
  if ((CONTRACT_ROLES as readonly string[]).includes(normalizeText(text))) {
    return refuse('FUNCAO_INVALIDA', 'Escolha a função na lista, em vez de digitá-la.');
  }
  return { ok: true, role: text };
}

export const PROVIDER_DOCUMENT_TYPES = [
  'contrato',
  'aditivo',
  'nivel_de_servico',
  'due_diligence',
  'certidao',
  'politica',
  'outro',
] as const;
export type ProviderDocumentType = (typeof PROVIDER_DOCUMENT_TYPES)[number];

export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

// `type`, e não `interface`, para caber no JSON do Prisma.
export type FieldSource = { fonte: string; autor: string | null; em: string };

/** Os campos de uma versão da ficha. */
export interface ProviderFields {
  name: string | null;
  legalName: string | null;
  cvmCode: string | null;
  anbimaCode: string | null;
  status: ProviderStatus;
  website: string | null;
  email: string | null;
  phone: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  notes: string | null;
}

/** O que a pessoa manda mudar: ausente não muda; nulo limpa. */
export type ProviderPatch = Partial<ProviderFields>;

export const EMPTY_PROVIDER: ProviderFields = {
  name: null,
  legalName: null,
  cvmCode: null,
  anbimaCode: null,
  status: 'ativo',
  website: null,
  email: null,
  phone: null,
  addressLine: null,
  city: null,
  state: null,
  zip: null,
  notes: null,
};

/** O nome de cada campo no contrato da API (e na lista de "o que mudou"). */
export const CONTRACT_NAME: Record<keyof ProviderFields, string> = {
  name: 'nome',
  legalName: 'razao_social',
  cvmCode: 'codigo_cvm',
  anbimaCode: 'codigo_anbima',
  status: 'situacao',
  website: 'site',
  email: 'email',
  phone: 'telefone',
  addressLine: 'endereco',
  city: 'cidade',
  state: 'uf',
  zip: 'cep',
  notes: 'observacoes',
};

export type ProviderEdit =
  | {
      ok: true;
      changed: string[];
      fields: ProviderFields;
      fieldSources: Record<string, FieldSource>;
    }
  | Refusal;

const CVM_CODE = /^\d{1,10}$/;
const ANBIMA_CODE = /^[A-Za-z0-9]{1,20}$/;
const ZIP = /^\d{8}$/;
const WEBSITE = /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i;

/**
 * Aplica a edição sobre a versão vigente. Só o campo alterado muda de fonte. Confere o formato dos
 * códigos da CVM e da ANBIMA, o CEP, a UF e o site. O nome de uso pode ser limpo: o prestador volta
 * a se chamar como os fundos o chamam.
 */
export function applyProviderEdit(
  current: ProviderFields,
  currentSources: Record<string, FieldSource>,
  patch: ProviderPatch,
  by: { author: string | null; at: Date },
): ProviderEdit {
  const fields: ProviderFields = { ...current };
  const changed: (keyof ProviderFields)[] = [];
  for (const key of Object.keys(CONTRACT_NAME) as (keyof ProviderFields)[]) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    (fields[key] as ProviderFields[typeof key]) = value;
    changed.push(key);
  }

  if (fields.cvmCode && !CVM_CODE.test(fields.cvmCode)) {
    return refuse('CODIGO_CVM_INVALIDO', 'O código CVM tem só dígitos (até 10).');
  }
  if (fields.anbimaCode && !ANBIMA_CODE.test(fields.anbimaCode)) {
    return refuse('CODIGO_ANBIMA_INVALIDO', 'O código ANBIMA tem só letras e números (até 20).');
  }
  if (fields.zip && !ZIP.test(fields.zip)) return refuse('CEP_INVALIDO', 'O CEP tem 8 dígitos.');
  if (fields.state && !(UFS as readonly string[]).includes(fields.state)) {
    return refuse('UF_INVALIDA', 'UF inválida.');
  }
  if (fields.website && !WEBSITE.test(fields.website)) {
    return refuse('SITE_INVALIDO', 'Site inválido: informe o endereço, como www.empresa.com.br.');
  }

  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = { ...currentSources };
  for (const key of changed) fieldSources[key] = manual;
  return { ok: true, changed: changed.map((key) => CONTRACT_NAME[key]), fields, fieldSources };
}

/** O prestador novo: o CNPJ confere os dígitos e o nome é obrigatório. */
export function checkNewProvider(draft: { cnpj: string; name: string }): { ok: true } | Refusal {
  if (!isValidCnpj(draft.cnpj))
    return refuse('CNPJ_INVALIDO', 'CNPJ inválido: confira os dígitos.');
  if (draft.name.trim().length < 2) {
    return refuse('NOME_OBRIGATORIO', 'Informe o nome do prestador.');
  }
  return { ok: true };
}

/** O contato novo faz sentido? Tem nome, e ninguém começa no futuro. */
export function checkContact(
  draft: { name: string; validFrom: string },
  today: string,
): { ok: true } | Refusal {
  if (draft.name.trim().length < 2) return refuse('NOME_OBRIGATORIO', 'Informe o nome.');
  if (draft.validFrom > today) {
    return refuse('VIGENCIA_FUTURA', 'O contato não pode começar no futuro.');
  }
  return { ok: true };
}

export interface ContractDraft {
  reference: string;
  validFrom: string;
  validTo: string | null;
  noticeDays: number | null;
}

export const NOTICE_DAYS_MAX = 720;

/**
 * O contrato novo faz sentido? Tem número ou título, o fim não vem antes do começo e o aviso prévio
 * é de 0 a 720 dias. O começo pode ser futuro: o contrato assinado vale a partir de uma data.
 */
export function checkContract(draft: ContractDraft): { ok: true } | Refusal {
  if (draft.reference.trim().length < 2) {
    return refuse('CONTRATO_SEM_REFERENCIA', 'Informe o número ou o título do contrato.');
  }
  if (draft.validTo && draft.validTo < draft.validFrom) {
    return refuse('VIGENCIA_INVALIDA', 'O fim do contrato é anterior ao começo.');
  }
  if (draft.noticeDays !== null && (draft.noticeDays < 0 || draft.noticeDays > NOTICE_DAYS_MAX)) {
    return refuse('AVISO_PREVIO_INVALIDO', `O aviso prévio vai de 0 a ${NOTICE_DAYS_MAX} dias.`);
  }
  return { ok: true };
}

export type ContractState = 'a_iniciar' | 'vigente' | 'a_vencer' | 'vencido' | 'rescindido';

/**
 * Onde o contrato está hoje: rescindido (tem data de rescisão), a iniciar (começa depois de hoje),
 * vencido (o fim previsto passou), a vencer (30 dias) ou vigente. O sem fim previsto fica vigente.
 */
export function contractState(
  contract: { validFrom: string; validTo: string | null; terminatedOn: string | null },
  today: string,
): ContractState {
  if (contract.terminatedOn) return 'rescindido';
  if (contract.validFrom > today) return 'a_iniciar';
  const validity: ValidityState = validityState(contract.validTo, today);
  return validity === 'sem_validade' ? 'vigente' : validity;
}

/** Vigente para valer na contagem: começou, não foi rescindido e o fim previsto não passou. */
export const isLiveContract = (state: ContractState): boolean =>
  state === 'vigente' || state === 'a_vencer';

/** A rescisão fica entre o começo do contrato e hoje. */
export function checkTermination(
  contract: { validFrom: string; terminatedOn: string | null },
  on: string,
  today: string,
): { ok: true } | Refusal {
  if (contract.terminatedOn) {
    return refuse('CONTRATO_JA_RESCINDIDO', 'O contrato já foi rescindido.');
  }
  if (on > today || on < contract.validFrom) {
    return refuse(
      'DATA_DE_RESCISAO_INVALIDA',
      'A rescisão fica entre o começo do contrato e hoje.',
    );
  }
  return { ok: true };
}

/* ------------------------------ quem o prestador atende ------------------------------ */

/** Uma linha de um fundo: quem presta qual função, como o fundo guarda. */
export interface FundProviderLine {
  fundId: string;
  fundName: string;
  /** Os seis prestadores fixos da ficha (CNPJ e nome digitados no fundo). */
  fixed: { role: FixedRole; cnpj: string | null; name: string | null }[];
  /** Os outros prestadores vigentes do fundo: o cargo é o texto digitado. */
  extras: { role: string; cnpj: string; name: string }[];
}

export interface ProviderLink {
  cnpj: string;
  role: string;
  fundId: string;
  fundName: string;
}

/**
 * Os vínculos prestador × função × fundo, e os nomes com que cada CNPJ aparece nos fundos. O
 * CNPJ sem dígitos válidos é ausência de identificador (regra de dado 2) e fica de fora.
 */
export function collectLinks(lines: readonly FundProviderLine[]): {
  links: ProviderLink[];
  names: Map<string, Map<string, number>>;
} {
  const links: ProviderLink[] = [];
  const names = new Map<string, Map<string, number>>();
  const add = (cnpj: string | null, name: string | null, role: string, line: FundProviderLine) => {
    if (!cnpj || !isValidCnpj(cnpj)) return;
    if (name?.trim()) {
      const counts = names.get(cnpj) ?? new Map<string, number>();
      counts.set(name.trim(), (counts.get(name.trim()) ?? 0) + 1);
      names.set(cnpj, counts);
    }
    const duplicate = links.some(
      (l) => l.cnpj === cnpj && l.fundId === line.fundId && l.role === role,
    );
    if (!duplicate) links.push({ cnpj, role, fundId: line.fundId, fundName: line.fundName });
  };
  for (const line of lines) {
    for (const f of line.fixed) add(f.cnpj, f.name, f.role, line);
    for (const e of line.extras) add(e.cnpj, e.name, e.role, line);
  }
  return { links, names };
}

/** O nome que mais aparece nos fundos; no empate, o primeiro em ordem alfabética. */
export function commonName(counts: Map<string, number> | undefined): string | null {
  if (!counts || counts.size === 0) return null;
  return (
    [...counts.entries()].sort(
      ([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'pt-BR'),
    )[0]?.[0] ?? null
  );
}

/** A busca casa com o nome, a razão social, o CNPJ (só dígitos, a partir de 3) ou o código CVM. */
export function matchesSearch(
  provider: { name: string; legalName: string | null; cnpj: string; cvmCode: string | null },
  search: string,
): boolean {
  const term = normalizeText(search);
  if (!term) return true;
  const digits = search.replace(/\D/g, '');
  if (digits.length >= 3 && (provider.cnpj.includes(digits) || provider.cvmCode === digits)) {
    return true;
  }
  return [provider.name, provider.legalName ?? ''].some((text) =>
    normalizeText(text).includes(term),
  );
}
