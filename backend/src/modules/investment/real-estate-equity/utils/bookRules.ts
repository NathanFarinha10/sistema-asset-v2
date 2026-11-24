/**
 * As regras da gravação de um book do Real Estate Equity (pacote real-estate-equity, regra 1.8).
 * Funções puras: conferem o nome e as alocações antes de gravar.
 *
 * Um book é um cenário de alocação sobre fluxos, não uma posição: a fatia de cada empreendimento
 * vai de 0 (exclusivo) a 100, o mesmo empreendimento aparece uma vez, e o empreendimento precisa ter
 * fluxo importado (sem fluxo ele não pesa no caixa do book, e o sistema anterior ignorava em
 * silêncio o que sumia; aqui a recusa é explícita).
 */

export interface AllocationInput {
  instrumentId: string;
  /** A fatia do projeto que o book compra (%). */
  stakePct: number;
}

export type BookCheck =
  | { ok: true; name: string; notes: string | null; allocations: AllocationInput[] }
  | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): BookCheck => ({ ok: false, code, message });

/** Fatia com até quatro casas, como o percentual do quadro societário. */
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

export function checkBook(
  input: { name: string; notes?: string | null; allocations: readonly AllocationInput[] },
  projectsWithFlow: ReadonlySet<string>,
): BookCheck {
  const name = input.name.trim();
  if (name === '') return refuse('NOME_DO_BOOK_VAZIO', 'Dê um nome ao book.');
  if (name.length > 120) {
    return refuse('NOME_DO_BOOK_LONGO', 'O nome do book tem no máximo 120 caracteres.');
  }
  const seen = new Set<string>();
  const allocations: AllocationInput[] = [];
  for (const item of input.allocations) {
    if (!Number.isFinite(item.stakePct) || item.stakePct <= 0 || item.stakePct > 100) {
      return refuse('FATIA_INVALIDA', 'A fatia de cada empreendimento deve ficar entre 0 e 100%.');
    }
    if (seen.has(item.instrumentId)) {
      return refuse(
        'EMPREENDIMENTO_REPETIDO',
        'O mesmo empreendimento aparece duas vezes: some as fatias numa só.',
      );
    }
    if (!projectsWithFlow.has(item.instrumentId)) {
      return refuse(
        'EMPREENDIMENTO_SEM_FLUXO',
        'Um dos empreendimentos não tem fluxo importado: sem ele não há caixa para somar.',
      );
    }
    seen.add(item.instrumentId);
    allocations.push({ instrumentId: item.instrumentId, stakePct: round4(item.stakePct) });
  }
  const notes = input.notes?.trim() ? input.notes.trim() : null;
  if (notes && notes.length > 1000) {
    return refuse('OBSERVACAO_LONGA', 'As observações têm no máximo 1.000 caracteres.');
  }
  return { ok: true, name, notes, allocations };
}
