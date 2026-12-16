import { isValidCnpj } from '@shared/domain/cnpj';
import { isValidCpf } from '@shared/domain/cpf';

/**
 * Cadastro › Pessoas (decisão do usuário de 11/11/2026: o cadastro nasce pela arquitetura nova;
 * os cotistas do sistema anterior entram depois, pelo protocolo). Funções puras.
 */

export const PERSON_KINDS = ['pf', 'pj'] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];

export const PERSON_ROLES = ['cotista', 'devedor', 'contraparte', 'prestador', 'contato'] as const;
export type PersonRoleId = (typeof PERSON_ROLES)[number];

export const KYC_STATUSES = ['nao_iniciado', 'em_analise', 'aprovado', 'reprovado'] as const;
export type KycStatus = (typeof KYC_STATUSES)[number];
/** A situação que a tela mostra: a registrada, ou "vencido" quando a validade passou. */
export type KycState = KycStatus | 'vencido';

export const RISK_LEVELS = ['baixo', 'medio', 'alto'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/** O perfil de investidor do cotista (pacote cotistas: os dois campos que o sistema anterior tinha). */
export const INVESTOR_PROFILES = ['geral', 'qualificado', 'profissional'] as const;
export type InvestorProfile = (typeof INVESTOR_PROFILES)[number];

export const SUITABILITY_LEVELS = ['conservador', 'moderado', 'arrojado'] as const;
export type SuitabilityLevel = (typeof SUITABILITY_LEVELS)[number];

/**
 * A conta do cliente no distribuidor é dado pessoal: guarda-se só com os 3 últimos caracteres à
 * vista (o pacote cotistas achou o número inteiro em texto livre na fila e na auditoria).
 */
export function maskAccount(raw: string | null): string | null {
  const value = raw?.replace(/\s+/g, '') ?? '';
  if (!value) return null;
  if (value.length <= 3) return value;
  return `${'*'.repeat(value.length - 3)}${value.slice(-3)}`;
}

export const PERSON_DOCUMENT_TYPES = [
  'identidade',
  'comprovante_endereco',
  'contrato_social',
  'procuracao',
  'ficha_cadastral',
  'kyc',
  'outro',
] as const;
export type PersonDocumentType = (typeof PERSON_DOCUMENT_TYPES)[number];

export const PERSON_ISSUES = ['sem_documento', 'sem_papel', 'kyc_pendente', 'kyc_vencido'] as const;
export type PersonIssue = (typeof PERSON_ISSUES)[number];

// `type`, e não `interface`, para caber no JSON do Prisma.
export type FieldSource = { fonte: string; autor: string | null; em: string };

/** Os campos de uma versão da pessoa. Datas em AAAA-MM-DD. */
export interface PersonFields {
  name: string;
  tradeName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  kycStatus: KycStatus;
  kycDate: string | null;
  kycValidUntil: string | null;
  riskLevel: RiskLevel | null;
  pep: boolean | null;
}

/** O que a pessoa manda mudar: ausente não muda; nulo limpa. */
export type PersonPatch = Partial<PersonFields>;

export const EMPTY_PERSON: PersonFields = {
  name: '',
  tradeName: null,
  email: null,
  phone: null,
  notes: null,
  kycStatus: 'nao_iniciado',
  kycDate: null,
  kycValidUntil: null,
  riskLevel: null,
  pep: null,
};

const CONTRACT_NAME: Record<keyof PersonFields, string> = {
  name: 'nome',
  tradeName: 'nome_fantasia',
  email: 'email',
  phone: 'telefone',
  notes: 'observacoes',
  kycStatus: 'kyc_situacao',
  kycDate: 'kyc_data',
  kycValidUntil: 'kyc_validade',
  riskLevel: 'risco',
  pep: 'pep',
};

type Refusal = { ok: false; code: string; message: string };
const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

/** O documento confere com o tipo da pessoa? CPF para PF, CNPJ para PJ. */
export function checkDocument(kind: PersonKind, document: string | null): { ok: true } | Refusal {
  if (document === null) return { ok: true };
  if (kind === 'pf' && !isValidCpf(document)) {
    return refuse('CPF_INVALIDO', 'CPF inválido: confira os dígitos.');
  }
  if (kind === 'pj' && !isValidCnpj(document)) {
    return refuse('CNPJ_INVALIDO', 'CNPJ inválido: confira os dígitos.');
  }
  return { ok: true };
}

export type PersonEdit =
  | {
      ok: true;
      changed: string[];
      fields: PersonFields;
      fieldSources: Record<string, FieldSource>;
    }
  | Refusal;

/**
 * Aplica a edição sobre a versão vigente. Só o campo alterado muda de fonte. O KYC é um
 * conjunto: aprovado pede a data e o risco; reprovado e em análise pedem a data; "não iniciado"
 * limpa a data e a validade.
 */
export function applyPersonEdit(
  current: PersonFields,
  currentSources: Record<string, FieldSource>,
  patch: PersonPatch,
  by: { author: string | null; at: Date; today: string },
): PersonEdit {
  const fields: PersonFields = { ...current };
  const changed: (keyof PersonFields)[] = [];
  const touch = (key: keyof PersonFields) => {
    if (!changed.includes(key)) changed.push(key);
  };
  for (const key of Object.keys(CONTRACT_NAME) as (keyof PersonFields)[]) {
    const value = patch[key];
    if (value === undefined || value === current[key]) continue;
    (fields[key] as PersonFields[typeof key]) = value;
    touch(key);
  }

  if (!fields.name.trim()) return refuse('NOME_OBRIGATORIO', 'A pessoa precisa de um nome.');
  if (fields.kycStatus === 'nao_iniciado') {
    for (const key of ['kycDate', 'kycValidUntil'] as const) {
      if (fields[key] !== null) {
        fields[key] = null;
        touch(key);
      }
    }
  } else {
    if (!fields.kycDate) {
      return refuse('KYC_SEM_DATA', 'Informe a data da análise de KYC.');
    }
    if (fields.kycDate > by.today) {
      return refuse('DATA_FUTURA', 'A data da análise de KYC não pode ser futura.');
    }
    if (fields.kycValidUntil && fields.kycValidUntil < fields.kycDate) {
      return refuse('VALIDADE_INVALIDA', 'A validade do KYC é anterior à data da análise.');
    }
    if (fields.kycStatus === 'aprovado' && !fields.riskLevel) {
      return refuse('KYC_SEM_RISCO', 'O KYC aprovado pede a classificação de risco.');
    }
    if (fields.kycStatus !== 'aprovado' && fields.kycValidUntil !== null) {
      fields.kycValidUntil = null;
      touch('kycValidUntil');
    }
  }

  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = { ...currentSources };
  for (const key of changed) fieldSources[key] = manual;
  return { ok: true, changed: changed.map((key) => CONTRACT_NAME[key]), fields, fieldSources };
}

/** A situação do KYC que vale hoje: o aprovado com a validade passada está vencido. */
export function kycState(
  fields: Pick<PersonFields, 'kycStatus' | 'kycValidUntil'>,
  today: string,
): KycState {
  if (fields.kycStatus === 'aprovado' && fields.kycValidUntil && fields.kycValidUntil < today) {
    return 'vencido';
  }
  return fields.kycStatus;
}

/** O que falta no cadastro. O contato não passa por KYC: é o papel dos outros que pede. */
export function personIssues(
  person: { document: string | null; fields: PersonFields; openRoles: string[] },
  today: string,
): PersonIssue[] {
  const issues: PersonIssue[] = [];
  if (!person.document) issues.push('sem_documento');
  if (person.openRoles.length === 0) issues.push('sem_papel');
  const needsKyc = person.openRoles.some((role) => role !== 'contato');
  const state = kycState(person.fields, today);
  if (needsKyc && state === 'vencido') issues.push('kyc_vencido');
  else if (needsKyc && state !== 'aprovado') issues.push('kyc_pendente');
  return issues;
}

export interface RoleDraft {
  role: PersonRoleId;
  fundId: string | null;
  relatedPersonId: string | null;
  validFrom: string;
  /** Só no papel de cotista: a subclasse, o distribuidor e o perfil. */
  classId?: string | null;
  distributorId?: string | null;
  accountRef?: string | null;
  investorProfile?: InvestorProfile | null;
  suitability?: SuitabilityLevel | null;
  suitabilityDate?: string | null;
}

/**
 * O papel novo faz sentido? Contato é de alguém; os outros papéis, não. Subclasse, distribuidor,
 * conta, perfil e suitability são do cotista; a subclasse pede o fundo; o distribuidor não é a
 * própria pessoa. O mesmo papel vigente (com o mesmo fundo, subclasse, distribuidor e pessoa
 * relacionada) não se repete.
 */
export function checkRole(
  personId: string,
  draft: RoleDraft,
  open: {
    role: string;
    fundId: string | null;
    relatedPersonId: string | null;
    classId?: string | null;
    distributorId?: string | null;
  }[],
  today: string,
): { ok: true } | Refusal {
  if (draft.validFrom > today) {
    return refuse('VIGENCIA_FUTURA', 'O papel não pode começar no futuro.');
  }
  if (draft.role === 'contato') {
    if (!draft.relatedPersonId) {
      return refuse('CONTATO_SEM_DONO', 'Diga de quem esta pessoa é contato.');
    }
    if (draft.relatedPersonId === personId) {
      return refuse('CONTATO_DE_SI', 'A pessoa não é contato dela mesma.');
    }
  } else if (draft.relatedPersonId) {
    return refuse('RELACAO_SO_NO_CONTATO', 'Só o papel de contato aponta para outra pessoa.');
  }
  const shareholderFields = [
    draft.classId,
    draft.distributorId,
    draft.accountRef,
    draft.investorProfile,
    draft.suitability,
    draft.suitabilityDate,
  ].some((v) => v !== null && v !== undefined);
  if (draft.role !== 'cotista' && shareholderFields) {
    return refuse(
      'CAMPOS_SO_DO_COTISTA',
      'Subclasse, distribuidor, conta, perfil e suitability são só do papel de cotista.',
    );
  }
  if (draft.classId && !draft.fundId) {
    return refuse('CLASSE_SEM_FUNDO', 'Escolha o fundo da subclasse.');
  }
  if (draft.distributorId && draft.distributorId === personId) {
    return refuse('DISTRIBUIDOR_DE_SI', 'A pessoa não é distribuidora dela mesma.');
  }
  if (draft.accountRef && !draft.distributorId) {
    return refuse('CONTA_SEM_DISTRIBUIDOR', 'A conta é no distribuidor: escolha o distribuidor.');
  }
  if (draft.suitabilityDate && !draft.suitability) {
    return refuse('DATA_SEM_SUITABILITY', 'Informe o suitability da data.');
  }
  if (draft.suitabilityDate && draft.suitabilityDate > today) {
    return refuse('SUITABILITY_FUTURO', 'A data do suitability não pode ser futura.');
  }
  const twin = open.some(
    (r) =>
      r.role === draft.role &&
      r.fundId === draft.fundId &&
      r.relatedPersonId === draft.relatedPersonId &&
      (r.classId ?? null) === (draft.classId ?? null) &&
      (r.distributorId ?? null) === (draft.distributorId ?? null),
  );
  if (twin) return refuse('PAPEL_JA_EXISTE', 'A pessoa já tem este papel, vigente.');
  return { ok: true };
}

const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A busca casa com o nome, o nome fantasia ou o documento (só dígitos, a partir de 3). */
export function matchesSearch(
  person: { document: string | null; fields: Pick<PersonFields, 'name' | 'tradeName'> },
  search: string,
): boolean {
  const term = normalize(search.trim());
  if (!term) return true;
  const digits = search.replace(/\D/g, '');
  if (digits.length >= 3 && person.document?.includes(digits)) return true;
  return [person.fields.name, person.fields.tradeName ?? ''].some((text) =>
    normalize(text).includes(term),
  );
}
