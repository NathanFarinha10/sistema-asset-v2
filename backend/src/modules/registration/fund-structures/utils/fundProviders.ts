import { isValidCnpj } from '@shared/domain/cnpj';

/**
 * Os outros prestadores do fundo (27/11/2026), além dos seis fixos da ficha: consultor, assessor
 * jurídico, agente fiduciário... O cargo é texto digitado; o prestador se identifica pelo CNPJ
 * (pacote cadastro-mestre, regra 16). Funções puras.
 */

export const PROVIDER_ROLE_MAX = 80;

type Refusal = { ok: false; code: string; message: string };
const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });

/** Os cargos dos seis prestadores fixos, que não se repetem aqui. */
const FIXED_ROLES = [
  'gestora',
  'gestor',
  'administrador',
  'custodiante',
  'custodia',
  'auditor',
  'escriturador',
  'distribuidor',
];

const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export interface ExtraProviderDraft {
  role: string;
  /** Só dígitos. */
  cnpj: string;
  name: string;
  /** AAAA-MM-DD. */
  validFrom: string;
}

/**
 * O prestador novo faz sentido? O cargo vai de 2 a 80 caracteres e não é um dos seis fixos (esses
 * têm campo próprio); o CNPJ confere os dígitos; o nome é obrigatório; o mesmo cargo com o mesmo
 * CNPJ não se repete, vigente; e ninguém começa no futuro.
 */
export function checkExtraProvider(
  draft: ExtraProviderDraft,
  open: readonly { role: string; cnpj: string }[],
  today: string,
): { ok: true; role: string } | Refusal {
  const role = draft.role.trim().replace(/\s+/g, ' ');
  if (role.length < 2) return refuse('CARGO_OBRIGATORIO', 'Digite o que o prestador faz no fundo.');
  if (role.length > PROVIDER_ROLE_MAX) {
    return refuse('CARGO_LONGO', `O cargo tem no máximo ${PROVIDER_ROLE_MAX} caracteres.`);
  }
  if (FIXED_ROLES.includes(plain(role))) {
    return refuse(
      'CARGO_JA_TEM_CAMPO',
      'Este prestador já tem campo próprio na ficha: use o formulário do fundo.',
    );
  }
  if (!isValidCnpj(draft.cnpj)) {
    return refuse('CNPJ_INVALIDO', 'CNPJ inválido: confira os dígitos.');
  }
  if (draft.name.trim().length < 2)
    return refuse('NOME_OBRIGATORIO', 'Informe o nome do prestador.');
  if (draft.validFrom > today) {
    return refuse('VIGENCIA_FUTURA', 'O prestador não pode começar no futuro.');
  }
  if (open.some((p) => plain(p.role) === plain(role) && p.cnpj === draft.cnpj)) {
    return refuse('PRESTADOR_JA_EXISTE', 'Este prestador já está registrado neste cargo, vigente.');
  }
  return { ok: true, role };
}
