import { randomUUID } from 'node:crypto';

import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/ledgerRepository';
import { sourcePortfolio } from '../repositories/sourcePortfolioRepository';
import type { LedgerEntry } from '../types/ledger.types';
import { entriesFromBoleta, type Boleta, type EntryDraft } from '../utils/boleta';
import { openingBalanceFrom } from '../utils/openingBalance';
import { bookAt } from '../utils/positionEngine';
import { reconcileBook } from '../utils/reconcile';

/**
 * Abre o livro de uma classe no dia de corte (ADR 0003, adendo de 04/11/2026): o saldo
 * inicial sai da carteira de fonte do dia (reconstrução), e a partir daí a carteira é o livro.
 * Depois de gravar, o livro do dia é conferido contra a mesma carteira: tem de bater.
 */
export async function openLedgerCutoff(input: {
  fundCnpj: string;
  cutoffDate: string;
  source: string;
  reason: string;
  userId: string | null;
}) {
  const portfolio = await sourcePortfolio({
    fundCnpj: input.fundCnpj,
    positionDate: input.cutoffDate,
    source: input.source,
  });
  if (!portfolio) {
    throw new AppError('Não há carteira dessa fonte no dia de corte.', 404, {
      code: 'CARTEIRA_DO_CORTE_NAO_ENCONTRADA',
    });
  }
  if (!portfolio.fundId || !portfolio.classId) {
    throw new AppError('A carteira do corte não tem fundo e classe casados com o cadastro.', 409, {
      code: 'CORTE_SEM_CLASSE',
    });
  }
  if (await repository.findCutoff(portfolio.classId)) {
    throw new AppError('O livro desta classe já foi aberto.', 409, { code: 'LIVRO_JA_ABERTO' });
  }

  const opening = openingBalanceFrom(portfolio);
  if (!opening.ok) {
    throw new AppError(`O saldo inicial não abre: ${opening.problems.join(' ')}`, 409, {
      code: 'SALDO_INICIAL_INCOMPLETO',
      details: opening.problems,
    });
  }

  // Na memória de cálculo, a receber e a pagar são diferença entre PL e ativos, não provisão
  // lançada (pacote livro-e-cota-gerencial, armadilha 5): entram, marcados para investigar.
  const fromMemory = portfolio.source === 'memoria_de_calculo';
  const legs = opening.legs.map((leg) => ({
    ...leg,
    note:
      fromMemory && (leg.account === 'a_pagar' || leg.account === 'a_receber')
        ? 'Diferença entre PL e ativos na memória de cálculo; não é provisão lançada. A investigar.'
        : null,
  }));

  const { entry, cutoff } = await repository.openCutoff({
    fundId: portfolio.fundId,
    classId: portfolio.classId,
    cutoffDate: input.cutoffDate,
    sourcePositionId: portfolio.positionId,
    legs,
    description: `Saldo inicial do livro: carteira de ${input.cutoffDate} (${portfolio.source}, reconstrução)`,
    sourceRef: {
      carteira_de_fonte: portfolio.positionId,
      fonte: portfolio.source,
      reconstrucao: portfolio.reconstruction,
      pl: portfolio.netAssets,
      cotas: portfolio.quotaCount,
    },
    reason: input.reason,
    userId: input.userId,
  });

  const entries = await repository.entriesOf(portfolio.classId);
  const book = bookAt(entries, input.cutoffDate, new Date());
  const check = reconcileBook(book, portfolio);
  return {
    cutoffId: cutoff.id,
    entryId: entry.id,
    classId: portfolio.classId,
    legs: legs.length,
    netAssets: opening.checkNetAssets,
    difference: opening.difference,
    holdings: book.holdings.size,
    quotas: book.quotas,
    reconciliation: check,
  };
}

/* ------------------------------ boletas e estornos ------------------------------ */

/** O tipo do pedido de aprovação do estorno, e a chave que impede dois pedidos da mesma boleta. */
export const REVERSAL_KIND = 'estorno';
const reversalKey = (groupKey: string) => `${REVERSAL_KIND}:${groupKey}`;

const noLaterNegative = (entries: LedgerEntry[], fromDate: string): string[] => {
  const dates = [...new Set(entries.map((e) => e.tradeDate).filter((d) => d >= fromDate))].sort();
  const problems: string[] = [];
  for (const date of dates) {
    const book = bookAt(entries, date, new Date(8.64e15));
    for (const [instrumentId, holding] of book.holdings) {
      if (holding.quantity < -1e-9) {
        problems.push(
          `Em ${date} o livro ficaria com ${holding.quantity} do ativo ${instrumentId}: há uma venda posterior que depende desta posição.`,
        );
      }
    }
    if (book.quotas < -1e-9) problems.push(`Em ${date} o fundo ficaria com cotas negativas.`);
  }
  return [...new Set(problems)];
};

const asLedgerEntries = (drafts: EntryDraft[], classId: string, fundId: string): LedgerEntry[] =>
  drafts.map((draft, i) => ({
    ...draft,
    id: `novo-${i}`,
    fundId,
    classId,
    reversesId: null,
    recordedAt: new Date(),
    recordedBy: null,
    source: 'boleta',
    reconstruction: false,
  }));

/**
 * O livro de toda classe está aberto desde este dia (decisão do usuário de 11/12/2026). A classe
 * sem saldo inicial carregado começa vazia nele: o extrato e a posição do livro abrem, sem erro
 * de "livro não aberto". A classe com corte próprio (carga de saldo inicial) segue o seu. Lançar
 * boleta e calcular cota ainda pedem o saldo inicial carregado.
 */
export const DEFAULT_CUTOFF_DATE = '2026-12-01';

export const ledgerService = {
  books: () => repository.listBooks(DEFAULT_CUTOFF_DATE),

  async openBookOrFail(classId: string) {
    const cutoff = await repository.findCutoff(classId);
    if (!cutoff) {
      throw new AppError(
        'O saldo inicial desta classe ainda não foi carregado: sem ele não há posição para lançar boleta.',
        404,
        { code: 'LIVRO_NAO_ABERTO' },
      );
    }
    return cutoff;
  },

  /** O corte para leitura: o da classe, ou o dia em que o livro de todas passou a estar aberto. */
  async readCutoff(classId: string) {
    const cutoff = await repository.findCutoff(classId);
    return cutoff?.cutoffDate ?? new Date(`${DEFAULT_CUTOFF_DATE}T00:00:00.000Z`);
  },

  /** O extrato, com o pedido de estorno pendente de cada lançamento (se houver). */
  async statement(classId: string) {
    const [rows, pending] = await Promise.all([
      repository.statementOf(classId),
      pendingApprovalKeys(REVERSAL_KIND),
    ]);
    return rows.map((row) => {
      const boleta = (row.sourceRef as { boleta?: string } | null)?.boleta;
      return { ...row, pendingReversalId: pending.get(reversalKey(boleta ?? row.id)) ?? null };
    });
  },

  /** O livro "vigente em `date`, como sabíamos em `knownAt`", com os nomes dos ativos. */
  async book(classId: string, date: string, knownAt: Date) {
    const cutoffDate = await this.readCutoff(classId);
    const book = bookAt(await repository.entriesOf(classId), date, knownAt);
    const names = await repository.instrumentNames([...book.holdings.keys()]);
    return { cutoffDate: cutoffDate.toISOString().slice(0, 10), book, names };
  },

  /**
   * Lança uma boleta: confere a data (depois do corte, até hoje), o ativo, a quantidade
   * disponível e que nenhuma venda posterior fique sem posição; grava os lançamentos juntos.
   */
  async postBoleta(
    classId: string,
    boleta: Boleta,
    document: { tipo: string; numero: string | null; observacao: string | null },
    userId: string | null,
  ) {
    const cutoff = await this.openBookOrFail(classId);
    const cutoffDate = cutoff.cutoffDate.toISOString().slice(0, 10);
    if (boleta.tradeDate <= cutoffDate) {
      throw new AppError(
        `A operação é de ${boleta.tradeDate}, antes ou no dia do corte (${cutoffDate}): ela já está no saldo inicial.`,
        400,
        { code: 'ANTES_DO_CORTE' },
      );
    }
    if (boleta.tradeDate > dayInSaoPaulo(new Date())) {
      throw new AppError('A data da operação não pode ser futura.', 400, { code: 'DATA_FUTURA' });
    }
    if (boleta.instrumentId && !(await repository.instrumentExists(boleta.instrumentId))) {
      throw new AppError('O ativo não está no cadastro.', 400, { code: 'ATIVO_INEXISTENTE' });
    }

    const existing = await repository.entriesOf(classId);
    const result = entriesFromBoleta(boleta, bookAt(existing, boleta.tradeDate, new Date()));
    if (!result.ok) {
      throw new AppError(result.problems.join(' '), 400, {
        code: 'BOLETA_INVALIDA',
        details: result.problems,
      });
    }
    const later = noLaterNegative(
      [...existing, ...asLedgerEntries(result.entries, classId, cutoff.fundId)],
      boleta.tradeDate,
    );
    if (later.length > 0) {
      throw new AppError(later.join(' '), 409, { code: 'POSICAO_NEGATIVA', details: later });
    }

    const groupId = randomUUID();
    const ids = await repository.postEntries({
      fundId: cutoff.fundId,
      classId,
      groupId,
      document,
      entries: result.entries,
      userId,
    });
    return { groupId, entryIds: ids, gross: result.grossAmount, net: result.netAmount };
  },

  /**
   * Estorna um lançamento (e os outros da mesma boleta, como a liquidação). O saldo inicial não
   * se estorna: mudar o corte é outra decisão. Estornar não pode deixar venda posterior sem
   * posição.
   */
  async reverse(entryId: string, reason: string, userId: string | null) {
    const { group } = await this.reversalPlan(entryId);
    const ids = await repository.reverseEntries({ entries: group, reason, userId });
    return { reversed: group.map((g) => g.id), reversalIds: ids };
  },

  /**
   * Pede o estorno (pacote atividades: o estorno passa pelo segundo olho). Confere agora as
   * mesmas regras do estorno, para não mandar à aprovação o que já se sabe que não passa, e abre
   * o pedido; quem estorna é a aprovação, que confere de novo.
   */
  async requestReversal(entryId: string, reason: string, userId: string | null) {
    if (!userId) {
      throw new AppError('O pedido de estorno precisa de quem pede.', 401, {
        code: 'UNAUTHENTICATED',
      });
    }
    const { entry, group, groupKey } = await this.reversalPlan(entryId);
    const requestId = await openApprovalRequest({
      kind: REVERSAL_KIND,
      subjectType: 'lancamento',
      subjectId: entry.id,
      subjectLabel: entry.description,
      fundId: entry.fundId,
      payload: { entry_id: entry.id, class_id: entry.classId },
      before: {
        lancamentos: group.map((g) => ({
          id: g.id,
          tipo: g.kind,
          data_operacao: g.tradeDate.toISOString().slice(0, 10),
          descricao: g.description,
        })),
      },
      after: { efeito: 'Os lançamentos ficam anulados por estorno; nada é apagado.' },
      reason,
      requestedBy: userId,
      openKey: reversalKey(groupKey),
    });
    return { requestId, entries: group.map((g) => g.id) };
  },

  /** O que o estorno anula (a boleta inteira) e se ele pode acontecer agora. */
  async reversalPlan(entryId: string) {
    const entry = await repository.findEntry(entryId);
    if (!entry)
      throw new AppError('Lançamento não encontrado.', 404, { code: 'LANCAMENTO_NAO_ENCONTRADO' });
    if (entry.kind === 'estorno') {
      throw new AppError('Estorno não se estorna: lance de novo o que for certo.', 400, {
        code: 'ESTORNO_DE_ESTORNO',
      });
    }
    if (entry.kind === 'saldo_inicial') {
      throw new AppError('O saldo inicial não se estorna.', 400, { code: 'SALDO_INICIAL' });
    }
    if (entry.reversedBy) {
      throw new AppError('Este lançamento já foi estornado.', 409, { code: 'JA_ESTORNADO' });
    }
    const ref = entry.sourceRef as { boleta?: string } | null;
    const group = ref?.boleta
      ? (await repository.entriesOfGroup(entry.classId, ref.boleta)).filter((e) => !e.reversedBy)
      : [entry];

    const remaining = (await repository.entriesOf(entry.classId)).filter(
      (e) => !group.some((g) => g.id === e.id),
    );
    const earliest = group.map((g) => g.tradeDate.toISOString().slice(0, 10)).sort()[0];
    const later = noLaterNegative(remaining, earliest);
    if (later.length > 0) {
      throw new AppError(later.join(' '), 409, { code: 'POSICAO_NEGATIVA', details: later });
    }
    return { entry, group, groupKey: ref?.boleta ?? entry.id };
  },
};

/**
 * O executor do pedido de estorno: registrado no `app.ts`, para o módulo de Aprovações aplicar
 * a decisão sem importar o livro. O estorno fica em nome de quem pediu; quem aprovou fica no
 * pedido.
 */
export const reversalExecutor: ApprovalExecutor = {
  kind: REVERSAL_KIND,
  label: 'Estorno de lançamento',
  capability: 'estornar_lancamento',
  whereToSee: () => '/operacao/backoffice/lancamentos',
  async execute(request) {
    const result = await ledgerService.reverse(
      request.subjectId,
      request.reason,
      request.requestedBy,
    );
    return { anulados: result.reversed, estornos: result.reversalIds };
  },
};
