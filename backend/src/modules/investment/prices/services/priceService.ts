import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import { fundIdsInScope } from '@shared/database/managerScope';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { fundAllowed, type ManagerScope } from '@shared/domain/managerScope';
import { addDays } from '@shared/domain/liquidity/cashProjection';
import {
  checkPrice,
  PRICING_METHOD_VERSION,
  PRICING_POLICY,
  type PriceCheck,
} from '@shared/domain/pricing';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/priceRepository';

/**
 * Gestão › Backoffice › Preços (pacote livro-e-cota-gerencial, seção "Preços"; decisões do
 * usuário de 16/11/2026): todo ativo das carteiras, com o preço que a hierarquia escolhe, a
 * fonte e a data, o que falta, o que está antigo e o que varia acima do limite. O preço manual
 * vence as fontes no dia e passa por segundo olho; anular também.
 */

export const MANUAL_PRICE_REQUEST = 'preco_manual';
export const MANUAL_PRICE_ANNULMENT = 'anulacao_de_preco_manual';

/** Quanto para trás se procura preço: sem observação nessa janela, o ativo fica "sem preço". */
export const LOOKBACK_DAYS = 120;

const br = (iso: string) => iso.split('-').reverse().join('/');
const plain = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 10 });
const pct = (value: number) =>
  `${value.toLocaleString('pt-BR', { maximumFractionDigits: 2, signDisplay: 'always' })}%`;
const notFound = () =>
  new AppError('Preço manual não encontrado.', 404, { code: 'PRECO_NAO_ENCONTRADO' });

export interface PricedRow {
  instrumentId: string;
  name: string;
  category: string | null;
  houseFund: boolean;
  check: PriceCheck;
  holders: { classId: string; fundName: string; className: string | null; value: number }[];
  value: number;
}

async function checkAll(instrumentIds: string[], date: string) {
  const [infos, house, observations] = await Promise.all([
    repository.instrumentInfos(instrumentIds),
    repository.houseFundInstruments(instrumentIds),
    repository.observations(instrumentIds, addDays(date, -LOOKBACK_DAYS), date),
  ]);
  const byInstrument = new Map<string, typeof observations>();
  for (const o of observations) {
    const list = byInstrument.get(o.instrumentId) ?? [];
    list.push(o);
    byInstrument.set(o.instrumentId, list);
  }
  return { infos, house, byInstrument };
}

export const priceService = {
  /**
   * Os ativos das carteiras no dia, com o preço escolhido e o que chama atenção. Com `scope`, só as
   * carteiras dos fundos das gestoras da pessoa entram (quem detém, quanto vale, quantos ativos);
   * o preço de cada ativo continua sendo dado de mercado, escolhido pela hierarquia das fontes.
   */
  async overview(date: string | null, now = new Date(), scope?: ManagerScope) {
    const day = date ?? dayInSaoPaulo(now);
    const [allPortfolios, labels, pending, allowed] = await Promise.all([
      repository.latestPortfolios(day),
      repository.classes(),
      pendingApprovalKeys(MANUAL_PRICE_REQUEST),
      scope ? fundIdsInScope(scope) : Promise.resolve(null),
    ]);
    const portfolios = allPortfolios.filter((p) =>
      fundAllowed(allowed, labels.find((l) => l.classId === p.classId)?.fundId ?? null),
    );
    const holdings = new Map<string, PricedRow['holders']>();
    let unmatched = { count: 0, value: 0 };
    for (const p of portfolios) {
      const label = labels.find((l) => l.classId === p.classId);
      for (const line of p.lines) {
        const value = Number(line.marketValue);
        if (!line.instrumentId) {
          unmatched = { count: unmatched.count + 1, value: unmatched.value + value };
          continue;
        }
        const list = holdings.get(line.instrumentId) ?? [];
        const existing = list.find((h) => h.classId === p.classId);
        if (existing) existing.value += value;
        else {
          list.push({
            classId: p.classId as string,
            fundName: label?.fundName ?? '',
            className: label?.className ?? null,
            value,
          });
        }
        holdings.set(line.instrumentId, list);
      }
    }
    const ids = [...holdings.keys()];
    const { infos, house, byInstrument } = await checkAll(ids, day);
    const rows: PricedRow[] = ids.map((id) => {
      const holders = holdings.get(id) ?? [];
      return {
        instrumentId: id,
        name: infos.get(id)?.name ?? id,
        category: infos.get(id)?.category ?? null,
        houseFund: house.has(id),
        check: checkPrice(
          byInstrument.get(id) ?? [],
          { instrumentId: id, houseFund: house.has(id) },
          day,
        ),
        holders,
        value: holders.reduce((s, h) => s + h.value, 0),
      };
    });
    rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const count = (flag: string) =>
      rows.filter((r) => r.check.flags.includes(flag as never)).length;
    return {
      day,
      rows,
      unmatched,
      portfolios: portfolios.length,
      totals: {
        assets: rows.length,
        priced: rows.filter((r) => r.check.chosen).length,
        missing: count('sem_preco'),
        stale: count('antigo'),
        jumps: count('fora_do_padrao'),
        manual: count('manual'),
      },
      pendingRequests: pending.size,
    };
  },

  /**
   * Um ativo: as observações da janela, por data e fonte, e os preços manuais. O preço é dado de
   * mercado e fica aberto; o que o amarra a um fundo (qual fundo, qual subclasse e a carteira de
   * onde foi lido) só aparece se o fundo for de uma gestora da pessoa.
   */
  async instrument(
    instrumentId: string,
    date: string | null,
    now = new Date(),
    scope?: ManagerScope,
  ) {
    const day = date ?? dayInSaoPaulo(now);
    if (!(await repository.instrumentExists(instrumentId))) {
      throw new AppError('Ativo não encontrado.', 404, { code: 'ATIVO_NAO_ENCONTRADO' });
    }
    const allowed = scope ? await fundIdsInScope(scope) : null;
    const [{ infos, house, byInstrument }, labels, manual, pendingAnnul] = await Promise.all([
      checkAll([instrumentId], day),
      repository.classes(),
      repository.listManual({ instrumentId }),
      pendingApprovalKeys(MANUAL_PRICE_ANNULMENT),
    ]);
    const observations = (byInstrument.get(instrumentId) ?? []).sort(
      (a, b) => b.date.localeCompare(a.date) || a.source.localeCompare(b.source),
    );
    const people = await repository.userNames(
      manual.flatMap((m) => [m.requestedBy, m.approvedBy, m.annulledBy]),
    );
    return {
      day,
      name: infos.get(instrumentId)?.name ?? instrumentId,
      category: infos.get(instrumentId)?.category ?? null,
      check: checkPrice(observations, { instrumentId, houseFund: house.has(instrumentId) }, day),
      houseFund: house.has(instrumentId),
      observations: observations.map((o) => {
        const label = o.classId ? labels.find((l) => l.classId === o.classId) : undefined;
        if (o.classId && !fundAllowed(allowed, label?.fundId ?? null)) {
          return { ...o, classId: null, ref: null, fundName: null, className: null };
        }
        return { ...o, fundName: label?.fundName ?? null, className: label?.className ?? null };
      }),
      manual,
      people,
      pendingAnnulments: new Map(
        [...pendingAnnul.entries()].map(([key, id]) => [key.replace('anulacao_preco:', ''), id]),
      ),
    };
  },

  /** Pede o preço manual: outra pessoa aprova, e ele passa a vencer as fontes no dia. */
  async requestManual(
    input: { instrumentId: string; date: string; price: number; reason: string },
    by: string | null,
    now = new Date(),
  ) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    if (input.date > dayInSaoPaulo(now)) {
      throw new AppError('O preço não pode ser de uma data futura.', 400, {
        code: 'DATA_FUTURA',
      });
    }
    const detail = await this.instrument(input.instrumentId, input.date, now);
    if (await repository.activeManual(input.instrumentId, input.date)) {
      throw new AppError(
        `Já há preço manual de ${detail.name} em ${br(input.date)}. Anule-o para informar outro.`,
        409,
        { code: 'PRECO_MANUAL_EXISTE' },
      );
    }
    const current = detail.check.chosen;
    const change = current && current.price > 0 ? (input.price / current.price - 1) * 100 : null;
    const requestId = await openApprovalRequest({
      kind: MANUAL_PRICE_REQUEST,
      subjectType: 'instrumento',
      subjectId: input.instrumentId,
      subjectLabel: `${detail.name}: preço manual de ${br(input.date)}`,
      fundId: null,
      payload: {
        instrument_id: input.instrumentId,
        date: input.date,
        price: input.price,
        reason: input.reason,
      },
      before: {
        itens: [
          { rotulo: 'Ativo', valor: detail.name },
          { rotulo: 'Data', valor: br(input.date) },
          { rotulo: 'Preço informado', valor: plain(input.price) },
          {
            rotulo: 'Preço vigente',
            valor: current
              ? `${plain(current.price)} (${current.source}, ${br(current.date)})`
              : 'sem preço',
          },
          ...(change === null ? [] : [{ rotulo: 'Diferença', valor: pct(change) }]),
        ],
      },
      after: {
        efeito:
          'O preço manual vence as fontes no dia em todo fundo que tem o ativo, a partir da aprovação. A carteira do administrador não muda.',
      },
      reason: input.reason,
      requestedBy: by,
      openKey: `preco:${input.instrumentId}:${input.date}`,
    });
    return { requestId };
  },

  async requestAnnulment(id: string, reason: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const row = await repository.findManual(id);
    if (!row) throw notFound();
    if (row.annulledAt) {
      throw new AppError('O preço manual já foi anulado.', 409, { code: 'PRECO_ANULADO' });
    }
    const name =
      (await repository.instrumentInfos([row.instrumentId])).get(row.instrumentId)?.name ??
      row.instrumentId;
    const date = row.priceDate.toISOString().slice(0, 10);
    const requestId = await openApprovalRequest({
      kind: MANUAL_PRICE_ANNULMENT,
      subjectType: 'preco_manual',
      subjectId: id,
      subjectLabel: `${name}: anular o preço manual de ${br(date)}`,
      fundId: null,
      payload: { manual_price_id: id, instrument_id: row.instrumentId },
      before: {
        itens: [
          { rotulo: 'Ativo', valor: name },
          { rotulo: 'Data', valor: br(date) },
          { rotulo: 'Preço', valor: plain(Number(row.price)) },
          { rotulo: 'Motivo do preço', valor: row.reason },
        ],
      },
      after: {
        efeito:
          'O preço manual deixa de valer: volta a valer a fonte da hierarquia. Ele fica no histórico como anulado, com o motivo.',
      },
      reason,
      requestedBy: by,
      openKey: `anulacao_preco:${id}`,
    });
    return { requestId };
  },
};

export const POLICY_INFO = {
  methodVersion: PRICING_METHOD_VERSION,
  policy: PRICING_POLICY,
  lookbackDays: LOOKBACK_DAYS,
};

/** O executor do preço manual, registrado no `app.ts`. */
export const manualPriceExecutor: ApprovalExecutor = {
  kind: MANUAL_PRICE_REQUEST,
  label: 'Preço manual',
  capability: 'informar_preco',
  whereToSee: (request) => `/operacao/backoffice/precos?ativo=${request.subjectId}`,
  async execute(request) {
    const payload = request.payload as {
      instrument_id: string;
      date: string;
      price: number;
      reason: string;
    };
    // Confere de novo: outro pedido pode ter gravado o mesmo dia.
    if (await repository.activeManual(payload.instrument_id, payload.date)) {
      throw new AppError('Já há preço manual do ativo nesse dia.', 409, {
        code: 'PRECO_MANUAL_EXISTE',
      });
    }
    const id = await repository.createManual({
      instrumentId: payload.instrument_id,
      priceDate: payload.date,
      price: payload.price,
      reason: payload.reason,
      requestedBy: request.requestedBy,
      approvedBy: request.approvedBy,
    });
    return { preco_manual_id: id };
  },
};

/** O executor da anulação, registrado no `app.ts`. */
export const manualPriceAnnulmentExecutor: ApprovalExecutor = {
  kind: MANUAL_PRICE_ANNULMENT,
  label: 'Anulação de preço manual',
  capability: 'informar_preco',
  whereToSee: (request) =>
    `/operacao/backoffice/precos?ativo=${(request.payload as { instrument_id?: string }).instrument_id ?? ''}`,
  async execute(request) {
    const payload = request.payload as { manual_price_id: string };
    const row = await repository.findManual(payload.manual_price_id);
    if (!row) throw notFound();
    if (row.annulledAt) {
      throw new AppError('O preço manual já foi anulado.', 409, { code: 'PRECO_ANULADO' });
    }
    await repository.annulManual(row.id, request.approvedBy, request.reason, new Date());
    return { preco_manual_id: row.id };
  },
};
