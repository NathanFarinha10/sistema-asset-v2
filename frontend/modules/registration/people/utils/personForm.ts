import type { PersonDetail, PersonForm } from '../schemas/person.schemas';

/** Os campos de escrita: ausente não muda; `null` limpa. */
export interface PersonPayload {
  nome?: string;
  documento?: string | null;
  nome_fantasia?: string | null;
  email?: string | null;
  telefone?: string | null;
  observacoes?: string | null;
  kyc_situacao?: PersonForm['kyc_situacao'];
  kyc_data?: string | null;
  kyc_validade?: string | null;
  risco?: string | null;
  pep?: boolean | null;
}

export const EMPTY_PERSON_FORM: PersonForm = {
  tipo: 'pf',
  documento: '',
  nome: '',
  nome_fantasia: '',
  email: '',
  telefone: '',
  observacoes: '',
  kyc_situacao: 'nao_iniciado',
  kyc_data: '',
  kyc_validade: '',
  risco: '',
  pep: '',
};

/** O formulário de edição começa pelo que está registrado (um KYC vencido segue "aprovado"). */
export function formFromDetail(person: PersonDetail): PersonForm {
  return {
    tipo: person.tipo,
    documento: '',
    nome: person.nome,
    nome_fantasia: person.nome_fantasia ?? '',
    email: person.email ?? '',
    telefone: person.telefone ?? '',
    observacoes: person.observacoes ?? '',
    kyc_situacao: person.kyc.registrada,
    kyc_data: person.kyc.data ?? '',
    kyc_validade: person.kyc.validade ?? '',
    risco: person.kyc.risco ?? '',
    pep: person.kyc.pep === null ? '' : person.kyc.pep ? 'sim' : 'nao',
  };
}

const orNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());
const pepValue = (value: PersonForm['pep']): boolean | null =>
  value === '' ? null : value === 'sim';

/** Os campos do formulário já no formato da API (vazio vira `null`). */
function normalize(form: PersonForm) {
  const approved = form.kyc_situacao === 'aprovado';
  const started = form.kyc_situacao !== 'nao_iniciado';
  return {
    nome: form.nome.trim(),
    nome_fantasia: orNull(form.nome_fantasia),
    email: orNull(form.email),
    telefone: orNull(form.telefone),
    observacoes: orNull(form.observacoes),
    kyc_situacao: form.kyc_situacao,
    kyc_data: started ? orNull(form.kyc_data) : null,
    kyc_validade: approved ? orNull(form.kyc_validade) : null,
    risco: orNull(form.risco),
    pep: pepValue(form.pep),
  };
}

/** Pessoa nova: manda o documento (se houver) e os campos preenchidos. */
export function buildCreatePayload(form: PersonForm): PersonPayload & { tipo: string } {
  const next = normalize(form);
  const payload: PersonPayload & { tipo: string } = { tipo: form.tipo, nome: next.nome };
  const document = orNull(form.documento);
  if (document) payload.documento = document;
  if (next.nome_fantasia) payload.nome_fantasia = next.nome_fantasia;
  if (next.email) payload.email = next.email;
  if (next.telefone) payload.telefone = next.telefone;
  if (next.observacoes) payload.observacoes = next.observacoes;
  if (next.kyc_situacao !== 'nao_iniciado') {
    payload.kyc_situacao = next.kyc_situacao;
    if (next.kyc_data) payload.kyc_data = next.kyc_data;
    if (next.kyc_validade) payload.kyc_validade = next.kyc_validade;
  }
  if (next.risco) payload.risco = next.risco;
  if (next.pep !== null) payload.pep = next.pep;
  return payload;
}

/**
 * Edição: só o que mudou em relação ao que está registrado. O documento só entra quando a
 * pessoa ainda não tem um; depois dele, é imutável.
 */
export function buildUpdatePatch(person: PersonDetail, form: PersonForm): PersonPayload {
  const before = normalize(formFromDetail(person));
  const next = normalize(form);
  const patch: PersonPayload = {};
  if (next.nome !== before.nome) patch.nome = next.nome;
  if (next.nome_fantasia !== before.nome_fantasia) patch.nome_fantasia = next.nome_fantasia;
  if (next.email !== before.email) patch.email = next.email;
  if (next.telefone !== before.telefone) patch.telefone = next.telefone;
  if (next.observacoes !== before.observacoes) patch.observacoes = next.observacoes;
  if (next.kyc_situacao !== before.kyc_situacao) patch.kyc_situacao = next.kyc_situacao;
  if (next.kyc_data !== before.kyc_data) patch.kyc_data = next.kyc_data;
  if (next.kyc_validade !== before.kyc_validade) patch.kyc_validade = next.kyc_validade;
  if (next.risco !== before.risco) patch.risco = next.risco;
  if (next.pep !== before.pep) patch.pep = next.pep;
  const document = orNull(form.documento);
  if (document && !person.documento) patch.documento = document;
  return patch;
}
