import { planRecordFact, type AsOf } from '@shared/database/bitemporal';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/instrumentOwnershipRepository';
import * as profileRepository from '../repositories/instrumentProfileRepository';
import {
  checkHolders,
  holdingsTree,
  summarize,
  type Holder,
  type HoldingNode,
} from '@shared/domain/ownership';

/**
 * O quadro societário (Cadastro › Instrumentos › Participação). Quem detém quanto do instrumento,
 * com vigência, e o que ele detém (a cadeia para baixo). Trocar o quadro vale na hora, com autor e
 * histórico; a lista substitui a anterior, que fica guardada (ADR 0004).
 */

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const notFound = () =>
  new AppError('Instrumento não encontrado.', 404, { code: 'INSTRUMENT_NOT_FOUND' });

const nowAsOf = (now: Date): AsOf => ({ validAt: now, knownAt: now });

function rowAt<T extends { validFrom: Date; validTo: Date | null }>(rows: T[], at: Date) {
  return rows.find(
    (row) =>
      row.validFrom.getTime() <= at.getTime() &&
      (row.validTo === null || row.validTo.getTime() > at.getTime()),
  );
}

interface LabeledNode extends HoldingNode {
  name: string | null;
  category: string | null;
  children: LabeledNode[];
}

function collectIds(nodes: HoldingNode[], into = new Set<string>()): Set<string> {
  for (const node of nodes) {
    into.add(node.instrumentId);
    collectIds(node.children, into);
  }
  return into;
}

function label(
  nodes: HoldingNode[],
  labels: Map<string, { name: string; category: string }>,
): LabeledNode[] {
  return nodes.map((node) => ({
    ...node,
    name: labels.get(node.instrumentId)?.name ?? null,
    category: labels.get(node.instrumentId)?.category ?? null,
    children: label(node.children, labels),
  }));
}

export const instrumentOwnershipService = {
  /** O quadro que vale numa data, o histórico e a cadeia para baixo. */
  async get(instrumentId: string, asOf: AsOf = nowAsOf(new Date())) {
    const category = await profileRepository.currentCategory(instrumentId, asOf.validAt);
    if (!category) throw notFound();

    const [ownership, rows] = await Promise.all([
      repository.ownershipsAt(asOf),
      repository.ownershipHistory(instrumentId),
    ]);
    const quadro = ownership.get(instrumentId) ?? [];
    const current = rowAt(rows, asOf.validAt);
    const tree = holdingsTree(ownership, instrumentId);

    const ids = new Set<string>([
      ...quadro.flatMap((holder) => (holder.instrumentId ? [holder.instrumentId] : [])),
      ...collectIds(tree),
    ]);
    const [labels, people] = await Promise.all([
      repository.instrumentLabels([...ids], asOf),
      repository.userNames(rows.flatMap((row) => (row.recordedBy ? [row.recordedBy] : []))),
    ]);

    return {
      quadro: {
        holders: quadro.map((holder) => ({
          ...holder,
          instrumentName: holder.instrumentId
            ? (labels.get(holder.instrumentId)?.name ?? null)
            : null,
          category: holder.instrumentId
            ? (labels.get(holder.instrumentId)?.category ?? null)
            : null,
        })),
        summary: summarize(quadro),
        validFrom: current?.validFrom ?? null,
        source: current?.source ?? null,
        note: current?.note ?? null,
      },
      detem: label(tree, labels),
      historico: rows.map((row) => ({
        id: row.id,
        validFrom: row.validFrom,
        validTo: row.validTo,
        knownFrom: row.knownFrom,
        source: row.source,
        note: row.note,
        recordedBy: row.recordedBy ? (people.get(row.recordedBy) ?? null) : null,
        holders: (Array.isArray(row.holders) ? row.holders : []).length,
      })),
    };
  },

  /**
   * Troca o quadro a partir de uma data (padrão: agora). A lista substitui o quadro que valia;
   * a antiga fica no histórico. Quadro vazio é válido (a fonte não tem sócios para o instrumento).
   */
  async replace(
    instrumentId: string,
    input: { holders: Holder[]; effectiveFrom: string | null; note: string | null },
    by: string | null,
    source = 'manual',
    now = new Date(),
  ) {
    const category = await profileRepository.currentCategory(instrumentId, now);
    if (!category) throw notFound();
    const from = input.effectiveFrom ? day(input.effectiveFrom) : now;
    if (from.getTime() > now.getTime()) {
      throw new AppError('A mudança não pode valer a partir do futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }

    const ownership = await repository.ownershipsAt(nowAsOf(now));
    const checked = checkHolders(instrumentId, input.holders, ownership);
    if (!checked.ok) throw new AppError(checked.message, 400, { code: checked.code });

    // Todo sócio que é instrumento precisa estar vigente no cadastro.
    const linked = checked.holders.flatMap((holder) =>
      holder.instrumentId ? [holder.instrumentId] : [],
    );
    const labels = await repository.instrumentLabels(linked, nowAsOf(now));
    const missing = linked.find((id) => !labels.has(id));
    if (missing) {
      throw new AppError('Um dos sócios não é um instrumento vigente do cadastro.', 400, {
        code: 'SOCIO_NAO_ENCONTRADO',
        details: { instrumento_id: missing },
      });
    }

    const known = await repository.knownOwnerships(instrumentId);
    const base = rowAt(known, from);
    const same =
      base !== undefined &&
      JSON.stringify(base.data.holders) === JSON.stringify(checked.holders) &&
      base.validFrom.getTime() <= from.getTime();
    if (same) {
      throw new AppError('Nada mudou: o quadro já é este.', 400, { code: 'SEM_MUDANCA' });
    }

    const plan = planRecordFact(known, {
      entityId: instrumentId,
      data: { holders: checked.holders, source, note: input.note, recordedBy: by },
      validFrom: from,
      validTo: base?.validTo ?? null,
      knownAt: now,
    });
    await repository.recordOwnership(instrumentId, plan);
    return { sum: checked.sum };
  },
};
