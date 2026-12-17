/**
 * Onde cada documento do fundo, da gestora ou do ativo está hoje: vigente, a vencer, vencido,
 * substituído por uma versão mais nova, retirado ou, no caso dos comunicados, só publicado. Função
 * pura (sem banco), usada pelo Cadastro (que mostra só o que vale) e pela Governança (que guarda
 * todo o histórico).
 *
 * A regra de "o que vale" (decisão de 17/12/2026):
 * - comunicado (fato relevante, ata, relatório gerencial, relatório do agente fiduciário...) é um
 *   fato com data, não uma versão: fica só no histórico (`group` = `comunicado`);
 * - regulamento, contrato, política, parecer e laudo têm versões: vale a mais nova de cada tipo
 *   (e da mesma contraparte, no contrato); a anterior vira "substituído";
 * - o que tem validade e já passou é "vencido"; o que foi retirado com motivo é "retirado".
 */

/** Quantos dias antes da validade o documento já conta como "a vencer". */
export const EXPIRING_DAYS = 30;

export type DocumentValidity = 'sem_validade' | 'vigente' | 'a_vencer' | 'vencido';
export type DocumentStanding = DocumentValidity | 'substituido' | 'retirado' | 'publicado';

const addDays = (day: string, days: number): string => {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

/** Onde está a validade do documento hoje: vencido, a vencer (30 dias), vigente ou sem validade. */
export function validityOf(validTo: string | null, today: string): DocumentValidity {
  if (!validTo) return 'sem_validade';
  if (validTo < today) return 'vencido';
  return validTo <= addDays(today, EXPIRING_DAYS) ? 'a_vencer' : 'vigente';
}

/** O que a regra lê de cada documento. Datas em AAAA-MM-DD; `createdAt` em ISO. */
export interface StandingDocument {
  id: string;
  group: string;
  type: string;
  title: string;
  counterparty: string | null;
  refDate: string;
  validTo: string | null;
  createdAt: string;
  withdrawn: boolean;
}

/**
 * Tipos que não têm "a versão mais nova": cada título é um documento à parte (o contrato de outro
 * tipo, o seguro, a certidão, a matrícula de cada imóvel, a garantia de cada operação...). Só a
 * versão de mesmo título e mesma contraparte substitui a anterior.
 */
const ONE_PER_TITLE = new Set([
  // Fundo.
  'contrato_outro',
  'outro_documento',
  // Gestora e ativo (17/12/2026).
  'outro',
  'seguro',
  'certidao',
  'certidao_onus',
  'matricula_imovel',
  'contrato_garantia',
  'contrato_cessao',
  'contrato_imovel',
]);

const norm = (value: string | null) => (value ?? '').trim().toLowerCase();

/** O que identifica "o mesmo documento em outra versão". */
const versionKey = (doc: StandingDocument) =>
  [doc.type, norm(doc.counterparty), ONE_PER_TITLE.has(doc.type) ? norm(doc.title) : ''].join('|');

/** Do mais novo para o mais antigo: data do documento, depois a de guarda, depois o id. */
const newestFirst = (a: StandingDocument, b: StandingDocument) =>
  b.refDate.localeCompare(a.refDate) ||
  b.createdAt.localeCompare(a.createdAt) ||
  b.id.localeCompare(a.id);

/** A situação de cada documento (pelo id) na data `today`. */
export function documentStandings(
  documents: readonly StandingDocument[],
  today: string,
): Map<string, DocumentStanding> {
  const standings = new Map<string, DocumentStanding>();
  const newest = new Map<string, string>();
  for (const doc of [...documents].sort(newestFirst)) {
    if (doc.withdrawn || doc.group === 'comunicado') continue;
    const key = versionKey(doc);
    if (!newest.has(key)) newest.set(key, doc.id);
  }
  for (const doc of documents) {
    if (doc.withdrawn) standings.set(doc.id, 'retirado');
    else if (doc.group === 'comunicado') standings.set(doc.id, 'publicado');
    else if (newest.get(versionKey(doc)) !== doc.id) standings.set(doc.id, 'substituido');
    else standings.set(doc.id, validityOf(doc.validTo, today));
  }
  return standings;
}

/** O documento ainda vale (aparece no Cadastro). */
export const isCurrentStanding = (standing: DocumentStanding): boolean =>
  standing === 'vigente' || standing === 'a_vencer' || standing === 'sem_validade';

/** Quantos documentos ficaram fora do que vale hoje, por motivo (o aviso do Cadastro). */
export interface OutsideCounts {
  vencidos: number;
  substituidos: number;
  retirados: number;
  comunicados: number;
}

export function countOutside(standings: Iterable<DocumentStanding>): OutsideCounts {
  const outside: OutsideCounts = { vencidos: 0, substituidos: 0, retirados: 0, comunicados: 0 };
  for (const standing of standings) {
    if (standing === 'vencido') outside.vencidos += 1;
    else if (standing === 'substituido') outside.substituidos += 1;
    else if (standing === 'retirado') outside.retirados += 1;
    else if (standing === 'publicado') outside.comunicados += 1;
  }
  return outside;
}
