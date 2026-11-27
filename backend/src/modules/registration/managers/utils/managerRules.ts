/**
 * Cadastro › Gestoras (27/11/2026): a ficha cadastral e regulatória das gestoras dos fundos
 * internos do grupo. A gestora é uma unidade da organização (nome e CNPJ vêm de Gestão ›
 * Organização); aqui só vivem o que a identifica na CVM e na ANBIMA, quem responde por ela e os
 * documentos. Funções puras, sem banco.
 */

export const MANAGER_STATUSES = ['ativa', 'suspensa', 'encerrada'] as const;
export type ManagerStatus = (typeof MANAGER_STATUSES)[number];

/** As categorias de administrador de carteiras da Resolução CVM 21. */
export const CVM_CATEGORIES = [
  'gestor_de_recursos',
  'administrador_fiduciario',
  'gestor_e_administrador',
] as const;
export type CvmCategory = (typeof CVM_CATEGORIES)[number];

/**
 * Os diretores que a CVM exige (gestão, compliance, risco e PLD: Resolução CVM 21, art. 4º, e a
 * 50). A mesma pessoa pode ocupar mais de um cargo. Cada cargo tem um só ocupante, vigente.
 */
export const DIRECTOR_ROLES = [
  'diretor_gestao',
  'diretor_compliance',
  'diretor_risco',
  'diretor_pld',
] as const;
export type DirectorRole = (typeof DIRECTOR_ROLES)[number];

/**
 * O que se escolhe ao registrar um responsável: um dos diretores ou "outro" (27/11/2026), que pede o
 * nome do cargo digitado. Os contatos operacional e comercial saíram da lista.
 */
export const OFFICER_ROLES = [...DIRECTOR_ROLES, 'outro'] as const;
export type OfficerRoleChoice = (typeof OFFICER_ROLES)[number];

/** O cargo digitado em "outro": de 2 a 80 caracteres, e que não se confunda com um código. */
export const OTHER_ROLE_MAX = 80;

export type RoleResolution =
  { ok: true; role: string } | { ok: false; code: string; message: string };

/**
 * O cargo que se grava: o código do diretor, ou, em "outro", o texto digitado (guardado como está
 * na coluna `role`). O texto não pode ser igual a um código nem a "outro".
 */
export function resolveOfficerRole(
  choice: OfficerRoleChoice,
  other: string | null,
): RoleResolution {
  if (choice !== 'outro') return { ok: true, role: choice };
  const text = (other ?? '').trim().replace(/\s+/g, ' ');
  if (text.length < 2) {
    return { ok: false, code: 'CARGO_OUTRO_VAZIO', message: 'Digite qual é o cargo.' };
  }
  if (text.length > OTHER_ROLE_MAX) {
    return {
      ok: false,
      code: 'CARGO_OUTRO_LONGO',
      message: `O cargo tem no máximo ${OTHER_ROLE_MAX} caracteres.`,
    };
  }
  if ((OFFICER_ROLES as readonly string[]).includes(text.toLowerCase())) {
    return { ok: false, code: 'CARGO_INVALIDO', message: 'Digite o nome do cargo por extenso.' };
  }
  return { ok: true, role: text };
}

/** O diretor é um só por cargo, vigente; o cargo digitado em "outro" pode se repetir. */
export const SINGLE_OFFICER_ROLES: readonly string[] = DIRECTOR_ROLES;

export const MANAGER_DOCUMENT_TYPES = [
  'contrato_social',
  'ato_declaratorio_cvm',
  'adesao_anbima',
  'formulario_referencia',
  'politica_risco',
  'politica_compliance',
  'codigo_etica',
  'seguro',
  'certidao',
  'outro',
] as const;
export type ManagerDocumentType = (typeof MANAGER_DOCUMENT_TYPES)[number];

export const MANAGER_ISSUES = [
  'sem_codigo_cvm',
  'sem_diretor_gestao',
  'sem_diretor_compliance',
  'sem_diretor_risco',
  'documento_vencido',
  'documento_a_vencer',
] as const;
export type ManagerIssue = (typeof MANAGER_ISSUES)[number];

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

/** Quantos dias antes da validade o documento já conta como "a vencer". */
export const EXPIRING_DAYS = 30;

// `type`, e não `interface`, para caber no JSON do Prisma.
export type FieldSource = { fonte: string; autor: string | null; em: string };

/** Os campos de uma versão da ficha. Datas em AAAA-MM-DD. */
export interface ManagerFields {
  legalName: string | null;
  cvmCode: string | null;
  anbimaCode: string | null;
  cvmCategory: CvmCategory | null;
  authorizationRef: string | null;
  authorizationDate: string | null;
  startedOn: string | null;
  status: ManagerStatus;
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
export type ManagerPatch = Partial<ManagerFields>;

export const EMPTY_MANAGER: ManagerFields = {
  legalName: null,
  cvmCode: null,
  anbimaCode: null,
  cvmCategory: null,
  authorizationRef: null,
  authorizationDate: null,
  startedOn: null,
  status: 'ativa',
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
export const CONTRACT_NAME: Record<keyof ManagerFields, string> = {
  legalName: 'razao_social',
  cvmCode: 'codigo_cvm',
  anbimaCode: 'codigo_anbima',
  cvmCategory: 'categoria_cvm',
  authorizationRef: 'ato_autorizacao',
  authorizationDate: 'data_autorizacao',
  startedOn: 'inicio_atividades',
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

type Refusal = { ok: false; code: string; message: string };
const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

export type ManagerEdit =
  | {
      ok: true;
      changed: string[];
      fields: ManagerFields;
      fieldSources: Record<string, FieldSource>;
    }
  | Refusal;

const CVM_CODE = /^\d{1,10}$/;
const ANBIMA_CODE = /^[A-Za-z0-9]{1,20}$/;
const ZIP = /^\d{8}$/;
const WEBSITE = /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i;

/**
 * Aplica a edição sobre a versão vigente. Só o campo alterado muda de fonte. Confere o formato
 * do que a CVM e a ANBIMA dão (códigos), o CEP, a UF, o site e que nenhuma data seja futura.
 */
export function applyManagerEdit(
  current: ManagerFields,
  currentSources: Record<string, FieldSource>,
  patch: ManagerPatch,
  by: { author: string | null; at: Date; today: string },
): ManagerEdit {
  const fields: ManagerFields = { ...current };
  const changed: (keyof ManagerFields)[] = [];
  for (const key of Object.keys(CONTRACT_NAME) as (keyof ManagerFields)[]) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    (fields[key] as ManagerFields[typeof key]) = value;
    changed.push(key);
  }

  if (fields.cvmCode && !CVM_CODE.test(fields.cvmCode)) {
    return refuse('CODIGO_CVM_INVALIDO', 'O código CVM tem só dígitos (até 10).');
  }
  if (fields.anbimaCode && !ANBIMA_CODE.test(fields.anbimaCode)) {
    return refuse('CODIGO_ANBIMA_INVALIDO', 'O código ANBIMA tem só letras e números (até 20).');
  }
  if (fields.zip && !ZIP.test(fields.zip)) {
    return refuse('CEP_INVALIDO', 'O CEP tem 8 dígitos.');
  }
  if (fields.state && !(UFS as readonly string[]).includes(fields.state)) {
    return refuse('UF_INVALIDA', 'UF inválida.');
  }
  if (fields.website && !WEBSITE.test(fields.website)) {
    return refuse('SITE_INVALIDO', 'Site inválido: informe o endereço, como www.empresa.com.br.');
  }
  if (fields.authorizationDate && fields.authorizationDate > by.today) {
    return refuse('DATA_FUTURA', 'A data da autorização não pode ser futura.');
  }
  if (fields.startedOn && fields.startedOn > by.today) {
    return refuse('DATA_FUTURA', 'O início das atividades não pode ser futuro.');
  }

  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = { ...currentSources };
  for (const key of changed) fieldSources[key] = manual;
  return { ok: true, changed: changed.map((key) => CONTRACT_NAME[key]), fields, fieldSources };
}

export interface OfficerDraft {
  /** O código do diretor ou o cargo digitado (já resolvido). */
  role: string;
  name: string;
  validFrom: string;
}

/** O responsável novo faz sentido? Diretor é um por cargo; ninguém começa no futuro. */
export function checkOfficer(
  draft: OfficerDraft,
  open: { role: string }[],
  today: string,
): { ok: true } | Refusal {
  if (draft.name.trim().length < 2) return refuse('NOME_OBRIGATORIO', 'Informe o nome.');
  if (draft.validFrom > today) {
    return refuse('VIGENCIA_FUTURA', 'O cargo não pode começar no futuro.');
  }
  if (SINGLE_OFFICER_ROLES.includes(draft.role) && open.some((o) => o.role === draft.role)) {
    return refuse(
      'CARGO_JA_OCUPADO',
      'Já há alguém neste cargo, vigente: encerre o responsável atual antes de registrar o novo.',
    );
  }
  return { ok: true };
}

export type DocumentState = 'sem_validade' | 'vigente' | 'a_vencer' | 'vencido';

const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Onde está a validade do documento hoje: vencido, a vencer (30 dias), vigente ou sem validade. */
export function documentState(validTo: string | null, today: string): DocumentState {
  if (!validTo) return 'sem_validade';
  if (validTo < today) return 'vencido';
  return validTo <= addDays(today, EXPIRING_DAYS) ? 'a_vencer' : 'vigente';
}

/**
 * O que falta ou pede atenção na ficha da gestora ativa: o código CVM, os diretores exigidos (gestão,
 * compliance e risco) e os documentos vencidos ou a vencer. Gestora suspensa ou encerrada não
 * pede nada.
 */
export function managerIssues(
  manager: {
    status: ManagerStatus;
    cvmCode: string | null;
    openRoles: readonly string[];
    documentValidities: readonly (string | null)[];
  },
  today: string,
): ManagerIssue[] {
  if (manager.status !== 'ativa') return [];
  const issues: ManagerIssue[] = [];
  if (!manager.cvmCode) issues.push('sem_codigo_cvm');
  if (!manager.openRoles.includes('diretor_gestao')) issues.push('sem_diretor_gestao');
  if (!manager.openRoles.includes('diretor_compliance')) issues.push('sem_diretor_compliance');
  if (!manager.openRoles.includes('diretor_risco')) issues.push('sem_diretor_risco');
  const states = manager.documentValidities.map((validTo) => documentState(validTo, today));
  if (states.includes('vencido')) issues.push('documento_vencido');
  if (states.includes('a_vencer')) issues.push('documento_a_vencer');
  return issues;
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A busca casa com o nome, a razão social, o CNPJ (só dígitos, a partir de 3) ou o código CVM. */
export function matchesSearch(
  manager: { name: string; legalName: string | null; cnpj: string | null; cvmCode: string | null },
  search: string,
): boolean {
  const term = normalize(search.trim());
  if (!term) return true;
  const digits = search.replace(/\D/g, '');
  if (digits.length >= 3 && (manager.cnpj?.includes(digits) || manager.cvmCode === digits)) {
    return true;
  }
  return [manager.name, manager.legalName ?? ''].some((text) => normalize(text).includes(term));
}
