import { cnpjDigits, isValidCnpj } from '@shared/domain/cnpj';
import { cpfDigits, isValidCpf } from '@shared/domain/cpf';

/**
 * Relações com Investidores (pedido do usuário de 9/12/2026). Regras puras.
 *
 * - Há dois **cadastros**: Investidores (tipo `investidor`) e Parceiros (distribuidor, prestador
 *   de serviço e originador). Quem está no cadastro tem situação (**ativo** ou **inativo**, este
 *   com motivo) e relacionamento (classificação, responsável, contatos e interações). O lead pode
 *   nascer sem CPF/CNPJ; o documento, quando vem, é conferido.
 * - A **prospecção** é o funil, para investidores e para parceiros: Início, Entrar em contato,
 *   Agendar reunião e Follow-up, terminando em **Fechada** (ganho) ou **Perdida** (com motivo).
 *   Ao **fechar**, a relação entra no cadastro do seu tipo, como ativa. Quem já está no cadastro
 *   não volta ao funil; para parar o relacionamento, inativa-se.
 * - Quem já é relacionamento da casa entra **direto** no cadastro, sem etapa de funil.
 *
 * As listas de instituição, área e classificação são catálogos no código: o sistema anterior
 * mostrava essas opções sem dizer a regra de cada uma (pacote oportunidades, divergências).
 */

const opts = <T extends string>(pairs: [T, string][]) =>
  pairs.map(([id, label]) => ({ id, label }));

export const PARTY_STAGES = [
  { id: 'inicio', label: 'Início' },
  { id: 'entrar_em_contato', label: 'Entrar em contato' },
  { id: 'agendar_reuniao', label: 'Agendar reunião' },
  { id: 'follow_up', label: 'Follow-up' },
] as const;
export const WON_STAGE = 'fechada';
export const LOST_STAGE = 'perdida';
export const ALL_STAGES: { id: string; label: string }[] = [
  ...PARTY_STAGES,
  { id: WON_STAGE, label: 'Fechada' },
  { id: LOST_STAGE, label: 'Perdida' },
];
export const PARTY_STAGE_IDS = ALL_STAGES.map((s) => s.id) as [string, ...string[]];
export const stageLabel = (id: string) => ALL_STAGES.find((s) => s.id === id)?.label ?? id;
export const isClosedStage = (id: string) => id === WON_STAGE || id === LOST_STAGE;

export type PartyStatus = 'aberto' | 'ganho' | 'perdido';
export const PARTY_STATUSES: { id: PartyStatus; label: string }[] = [
  { id: 'aberto', label: 'Aberto' },
  { id: 'ganho', label: 'Ganho' },
  { id: 'perdido', label: 'Perdido' },
];
export const partyStatus = (stage: string): PartyStatus =>
  stage === WON_STAGE ? 'ganho' : stage === LOST_STAGE ? 'perdido' : 'aberto';

export const PLAYER_TYPES = opts([
  ['investidor', 'Investidor'],
  ['distribuidor', 'Distribuidor'],
  ['prestador', 'Prestador de serviço'],
  ['originador', 'Originador'],
]);

/** Os dois cadastros: o tipo `investidor` vai para Investidores; os demais, para Parceiros. */
export type Registry = 'investidores' | 'parceiros';
export const REGISTRIES: { id: Registry; label: string }[] = [
  { id: 'investidores', label: 'Investidores' },
  { id: 'parceiros', label: 'Parceiros' },
];
export const REGISTRY_IDS = REGISTRIES.map((r) => r.id) as [Registry, ...Registry[]];
export const registryOf = (playerType: string): Registry =>
  playerType === 'investidor' ? 'investidores' : 'parceiros';

/** A situação da relação já cadastrada. */
export type RelationshipStatus = 'ativo' | 'inativo';
export const RELATIONSHIP_STATUSES: { id: RelationshipStatus; label: string }[] = [
  { id: 'ativo', label: 'Ativo' },
  { id: 'inativo', label: 'Inativo' },
];
export const RELATIONSHIP_STATUS_IDS = RELATIONSHIP_STATUSES.map((s) => s.id) as [
  RelationshipStatus,
  ...RelationshipStatus[],
];

export const INSTITUTION_TYPES = opts([
  ['banco', 'Banco'],
  ['family_office', 'Family Office'],
  ['fundacao', 'Fundação'],
  ['plataforma', 'Plataforma'],
  ['rpps', 'RPPS'],
  ['seguradora', 'Seguradora'],
  ['escritorio', 'Escritório de investimentos'],
  ['pessoa_fisica', 'Pessoa física'],
  ['outra', 'Outra'],
]);

export const AREAS = opts([
  ['imobiliario', 'Imobiliário'],
  ['credito_estruturado', 'Crédito Estruturado'],
  ['infraestrutura', 'Infraestrutura'],
  ['agro', 'Agro'],
]);

export const CLASSIFICATIONS = opts([
  ['a', 'A — estratégico'],
  ['b', 'B — relevante'],
  ['c', 'C — monitorar'],
]);

export const INTERACTION_KINDS = opts([
  ['ligacao', 'Ligação'],
  ['reuniao', 'Reunião'],
  ['email', 'E-mail'],
  ['mensagem', 'Mensagem'],
  ['outro', 'Outro'],
]);

const ids = <T extends { id: string }>(list: T[]) => list.map((i) => i.id) as [string, ...string[]];
export const PLAYER_TYPE_IDS = ids(PLAYER_TYPES);
export const INSTITUTION_TYPE_IDS = ids(INSTITUTION_TYPES);
export const AREA_IDS = ids(AREAS);
export const CLASSIFICATION_IDS = ids(CLASSIFICATIONS);
export const INTERACTION_KIND_IDS = ids(INTERACTION_KINDS);

/** O nome de um item de catálogo; o id desconhecido volta como veio. */
export const labelOf = (list: { id: string; label: string }[], id: string | null) =>
  id === null ? null : (list.find((i) => i.id === id)?.label ?? id);

// --------------------------------------------------------------------------------------------
// Documento
// --------------------------------------------------------------------------------------------

export type DocumentCheck =
  { ok: true; document: string | null } | { ok: false; code: string; message: string };

/**
 * O CPF ou CNPJ digitado, só com dígitos. Vazio é "não se sabe ainda" (o lead), e vale. Com
 * dígitos, precisa fechar o dígito verificador; sequência repetida (`00000000000000`) é
 * preenchimento, não identificador (regra 2 de dado).
 */
export function checkDocument(text: string | null | undefined): DocumentCheck {
  const raw = (text ?? '').trim();
  if (!raw) return { ok: true, document: null };
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 14 && isValidCnpj(cnpjDigits(digits))) {
    return { ok: true, document: digits };
  }
  if (digits.length === 11 && isValidCpf(cpfDigits(digits))) {
    return { ok: true, document: digits };
  }
  return {
    ok: false,
    code: 'DOCUMENTO_INVALIDO',
    message: 'O CPF ou CNPJ não confere. Corrija ou deixe em branco.',
  };
}

// --------------------------------------------------------------------------------------------
// Etapa da prospecção
// --------------------------------------------------------------------------------------------

export type MovePlan =
  | {
      ok: true;
      closedAt: Date | null;
      lostReason: string | null;
      /** Fechar a prospecção leva a relação ao cadastro do seu tipo. */
      registers: boolean;
    }
  | { ok: false; code: string; message: string };

/**
 * Mudar de etapa: a etapa existe, é outra, e a perda pede o motivo. Ao fechar ou perder a
 * relação ganha a data de encerramento; voltar a uma etapa aberta a reabre (a data e o motivo
 * saem, o histórico fica). Fechar leva a relação ao cadastro. Quem já está no cadastro não volta
 * ao funil: o que se faz é inativar.
 */
export function planPartyMove(
  from: string | null,
  to: string,
  input: { reason?: string; registered: boolean },
  now: Date,
): MovePlan {
  if (!ALL_STAGES.some((s) => s.id === to)) {
    return { ok: false, code: 'ETAPA_INVALIDA', message: 'Esta etapa não existe no fluxo.' };
  }
  if (input.registered) {
    return {
      ok: false,
      code: 'RELACAO_JA_CADASTRADA',
      message: 'A relação já está no cadastro. Para parar o relacionamento, inative-a.',
    };
  }
  if (from === to) {
    return { ok: false, code: 'MESMA_ETAPA', message: 'A relação já está nesta etapa.' };
  }
  if (to === LOST_STAGE) {
    const reason = (input.reason ?? '').trim();
    if (reason.length < 3) {
      return {
        ok: false,
        code: 'MOTIVO_OBRIGATORIO',
        message: 'Diga por que a relação foi perdida.',
      };
    }
    return { ok: true, closedAt: now, lostReason: reason, registers: false };
  }
  return {
    ok: true,
    closedAt: isClosedStage(to) ? now : null,
    lostReason: null,
    registers: to === WON_STAGE,
  };
}

// --------------------------------------------------------------------------------------------
// Situação no cadastro
// --------------------------------------------------------------------------------------------

export type StatusPlan =
  | { ok: true; status: RelationshipStatus; inactiveReason: string | null }
  | { ok: false; code: string; message: string };

/**
 * Ativar ou inativar uma relação já cadastrada. Inativar pede o motivo (o histórico fica, nada se
 * apaga); reativar limpa o motivo. Quem ainda não está no cadastro não tem situação.
 */
export function planRelationshipStatus(
  current: string | null,
  to: RelationshipStatus,
  input: { reason?: string; registered: boolean },
): StatusPlan {
  if (!input.registered) {
    return {
      ok: false,
      code: 'RELACAO_FORA_DO_CADASTRO',
      message: 'A relação ainda está na prospecção. Feche-a para entrar no cadastro.',
    };
  }
  if (current === to) {
    return {
      ok: false,
      code: 'MESMA_SITUACAO',
      message: to === 'ativo' ? 'A relação já está ativa.' : 'A relação já está inativa.',
    };
  }
  if (to === 'inativo') {
    const reason = (input.reason ?? '').trim();
    if (reason.length < 3) {
      return {
        ok: false,
        code: 'MOTIVO_OBRIGATORIO',
        message: 'Diga por que a relação foi inativada.',
      };
    }
    return { ok: true, status: 'inativo', inactiveReason: reason };
  }
  return { ok: true, status: 'ativo', inactiveReason: null };
}
