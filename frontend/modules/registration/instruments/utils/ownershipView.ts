import type { PickerOption } from '@/shared/components/ui/SearchPicker';

import type {
  HoldingNode,
  InstrumentOwnership,
  OwnershipPayload,
} from '../schemas/ownership.schemas';

/**
 * A leitura e a edição do quadro societário na tela: formato do percentual, a cadeia em linhas e
 * a conferência do que a pessoa digitou. As regras de verdade (soma, ciclo, repetição) são da API;
 * aqui só se evita mandar o que se vê errado.
 */

/** Percentual com até quatro casas (0,0798%), sem zeros sobrando. */
export function formatStake(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(value)}%`;
}

export interface HoldingRow {
  key: string;
  depth: number;
  node: HoldingNode;
}

/** A árvore em linhas, cada uma com a profundidade para o recuo. */
export function flattenHoldings(nodes: HoldingNode[], depth = 0, trail = ''): HoldingRow[] {
  return nodes.flatMap((node, index) => {
    const key = `${trail}/${node.instrumento_id}:${index}`;
    return [{ key, depth, node }, ...flattenHoldings(node.detem, depth + 1, key)];
  });
}

/** Uma linha do quadro em edição: um instrumento do cadastro ou só um nome. */
export interface HolderDraft {
  /** O sócio é um instrumento do cadastro ou só um nome (parceiro de fora). */
  mode: 'instrument' | 'name';
  instrument: PickerOption | null;
  name: string;
  /** Texto como digitado, com vírgula ou ponto; vazio = sem percentual. */
  pct: string;
}

export const emptyHolder = (): HolderDraft => ({
  mode: 'instrument',
  instrument: null,
  name: '',
  pct: '',
});

/**
 * O percentual digitado: com vírgula, o ponto é de milhar ("1.000,5"); sem vírgula, o ponto é
 * decimal ("0.3"), como a planilha traz. Vazio ou ilegível dá `NaN`.
 */
export function parseStake(text: string): number {
  const clean = text.trim().replace(/%$/, '').trim();
  if (clean === '') return NaN;
  return Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean);
}

/** O quadro vigente como linhas editáveis. */
export function toDrafts(ownership: InstrumentOwnership): HolderDraft[] {
  return ownership.quadro.socios.map((holder) => ({
    mode: holder.instrumento_id ? ('instrument' as const) : ('name' as const),
    instrument: holder.instrumento_id
      ? { id: holder.instrumento_id, label: holder.nome ?? 'Instrumento', detail: null }
      : null,
    name: holder.instrumento_id ? '' : (holder.nome ?? ''),
    pct: holder.percentual === null ? '' : String(holder.percentual).replace('.', ','),
  }));
}

export type DraftCheck =
  { ok: true; payload: OwnershipPayload['socios'] } | { ok: false; message: string };

/** Confere as linhas e monta o que vai para a API; linha totalmente vazia é ignorada. */
export function toPayload(drafts: HolderDraft[]): DraftCheck {
  const socios: OwnershipPayload['socios'] = [];
  for (const [index, draft] of drafts.entries()) {
    const instrument = draft.mode === 'instrument' ? draft.instrument : null;
    const name = draft.mode === 'name' ? draft.name.trim() : '';
    const pctText = draft.pct.trim();
    if (!instrument && !name && !pctText) continue;
    const row = `Sócio ${index + 1}`;
    if (!instrument && !name) {
      return {
        ok: false,
        message:
          draft.mode === 'instrument'
            ? `${row}: escolha o instrumento no cadastro.`
            : `${row}: digite o nome do sócio.`,
      };
    }
    let percentual: number | null = null;
    if (pctText) {
      percentual = parseStake(pctText);
      if (!Number.isFinite(percentual) || percentual <= 0 || percentual > 100) {
        return { ok: false, message: `${row}: o percentual deve ficar entre 0 e 100.` };
      }
    }
    socios.push({
      instrumento_id: instrument?.id ?? null,
      nome: instrument ? null : name,
      percentual,
    });
  }
  return { ok: true, payload: socios };
}

/** A soma dos percentuais digitados, para o aviso antes de salvar. */
export function draftSum(drafts: HolderDraft[]): number {
  return drafts.reduce((total, draft) => {
    const value = parseStake(draft.pct);
    return total + (Number.isFinite(value) ? value : 0);
  }, 0);
}
