import { openApprovalRequest, pendingApprovalKeys } from '@shared/database/approvalRequests';
import type { ApprovalExecutor } from '@shared/domain/approvals';
import { addBusinessDays, businessDaysBetween, dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/reconciliationRepository';
import { bridge, compareDays, provisionBalances, suggest } from '../utils/investigate';
import {
  BREAK_CAUSE_LABELS,
  BREAK_KIND_LABELS,
  RECONCILIATION_METHOD_VERSION,
  RECONCILIATION_POLICY,
  type BreakCause,
  type BreakUnit,
} from '../utils/policy';
import { reconcile, sameDifference, type ComputedBreak } from '../utils/reconcile';

/**
 * Operação › Backoffice › Reconciliação (pacote reconciliacao; decisões do usuário de
 * 11/11/2026). O livro contra a carteira do administrador, no mesmo dia, nas classes com livro
 * aberto; a quebra tem causa, dono e histórico; justificar pede a aprovação de outra pessoa; o
 * arquivo que não fecha consigo mesmo é uma quebra só por classe. Nenhuma operação nasce daqui.
 */

export const BREAK_JUSTIFICATION = 'justificativa_de_quebra';
const justificationKey = (breakId: string) => `quebra:${breakId}`;
const FILE_BREAK = 'arquivo_inconsistente';

const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrada.`, 404, { code });
const br = (iso: string) => iso.split('-').reverse().join('/');
const brl = (value: number | null) =>
  value === null ? '—' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plain = (value: number | null) =>
  value === null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: 8 });
const show = (value: number | null, unit: string) => (unit === 'valor' ? brl(value) : plain(value));
const num = (value: { toString(): string } | null) =>
  value === null ? null : Number(value.toString());

export const reconciliationService = {
  /** As classes com a situação de cada uma: livro, última carteira, última execução e quebras. */
  async overview() {
    const [classes, runs, counts] = await Promise.all([
      repository.classes(),
      repository.lastRuns(),
      repository.breakCounts(),
    ]);
    return classes
      .filter((c) => c.portfolios > 0 || c.cutoffDate)
      .map((c) => {
        const run = runs.get(c.classId) ?? null;
        const count = (status: string) =>
          counts.find((r) => r.classId === c.classId && r.status === status)?.count ?? 0;
        return {
          ...c,
          lastRun: run ? { date: run.date, runAt: run.runAt, breaks: run.breakCount } : null,
          open: count('aberta'),
          justified: count('justificada'),
          resolved: count('resolvida'),
        };
      });
  },

  /** Reconcilia o livro de uma classe com a carteira do administrador de um dia. */
  async run(classId: string, date: string, by: string | null, now = new Date()) {
    const label = await repository.classLabel(classId);
    if (!label) throw notFound('Classe', 'CLASSE_NAO_ENCONTRADA');
    if (!label.cutoffDate) {
      throw new AppError(
        'O livro desta classe ainda não foi aberto: não há o que comparar com o administrador. Use a investigação entre duas carteiras.',
        409,
        { code: 'LIVRO_NAO_ABERTO' },
      );
    }
    if (date < label.cutoffDate) {
      throw new AppError(`Antes do corte do livro (${br(label.cutoffDate)}) não há livro.`, 400, {
        code: 'ANTES_DO_CORTE',
      });
    }
    const administrator = await repository.adminPortfolioAt(classId, date);
    if (!administrator) {
      throw new AppError(`Não há carteira do administrador em ${br(date)}.`, 404, {
        code: 'SEM_CARTEIRA_DO_ADMINISTRADOR',
      });
    }
    if (!administrator.reconciled) {
      throw new AppError(
        'A carteira do administrador deste dia não fecha consigo mesma: ela não entra na reconciliação. Veja a quebra de arquivo da classe.',
        409,
        { code: 'ARQUIVO_INCONSISTENTE' },
      );
    }
    const valuation = await repository.bookValuation(classId, date);
    if (!valuation) {
      throw new AppError(
        'A cota gerencial deste dia ainda não foi calculada. Calcule-a em Operação › Backoffice › Livro de transações e reconcilie de novo.',
        409,
        { code: 'COTA_NAO_CALCULADA' },
      );
    }
    if (valuation.entriesAfter > 0) {
      throw new AppError(
        `Há ${valuation.entriesAfter} lançamento(s) no livro depois do último cálculo da cota gerencial. Recalcule a cota e reconcilie de novo.`,
        409,
        { code: 'COTA_DESATUALIZADA' },
      );
    }

    const names = await repository.instrumentNames(valuation.lines.map((l) => l.instrumento_id));
    const book = {
      lines: valuation.lines.map((l) => ({
        instrumentId: l.instrumento_id,
        quantity: l.quantidade,
        price: l.preco,
        value: l.valor,
      })),
      cash: valuation.cash,
      receivables: valuation.receivables,
      payables: valuation.payables,
      quotas: valuation.quotas,
      netAssets: valuation.netAssets,
      quotaValue: valuation.quotaValue,
    };
    const computed = reconcile(book, administrator, RECONCILIATION_POLICY, names);

    // A diferença já justificada, com o mesmo valor, continua justificada.
    const justified = await repository.justifiedBreaks(classId);
    const stillJustified = (b: ComputedBreak) =>
      justified.some(
        (j) =>
          j.key === b.key &&
          sameDifference(num(j.justifiedDifference), b.difference, b.unit, RECONCILIATION_POLICY),
      );
    const toOpen = computed.filter((b) => !stillJustified(b));
    const keys = new Set(toOpen.map((b) => b.key));
    const open = await repository.openBreaks(classId);
    const resolveIds = open
      .filter(
        (b) =>
          b.kind !== FILE_BREAK &&
          !keys.has(b.key) &&
          b.lastDate.toISOString().slice(0, 10) <= date,
      )
      .map((b) => b.id);

    const adminCash = administrator.lines
      .filter((l) => l.block === 'caixa')
      .reduce((t, l) => t + l.marketValue, 0);
    const result = {
      livro: {
        avaliacao_id: valuation.id,
        situacao_da_cota: valuation.status,
        caixa: book.cash,
        a_receber: book.receivables,
        a_pagar: book.payables,
        cotas: book.quotas,
        pl: book.netAssets,
        cota: book.quotaValue,
        ativos: book.lines.length,
      },
      administrador: {
        carteira_id: administrator.positionId,
        fonte: administrator.source,
        caixa: adminCash,
        a_receber: administrator.receivables,
        a_pagar: administrator.payables,
        cotas: administrator.quotaCount,
        pl: administrator.netAssets,
        cota: administrator.quotaValue,
        linhas: administrator.lines.length,
      },
      quebras: computed,
      ja_justificadas: computed.length - toOpen.length,
    };
    const applied = await repository.applyRun({
      fundId: label.fundId,
      classId,
      date,
      adminPositionId: administrator.positionId,
      valuationId: valuation.id,
      methodVersion: RECONCILIATION_METHOD_VERSION,
      policy: RECONCILIATION_POLICY,
      result,
      breaks: toOpen.map((b) => ({ ...b, details: { data: date, fonte: administrator.source } })),
      resolveIds,
      subjectLabel: `${label.fundName} › ${label.className}`,
      kindLabels: BREAK_KIND_LABELS,
      dueDate: addBusinessDays(dayInSaoPaulo(now), 2),
      by,
      now,
    });
    return { ...applied, computed: computed.length, alreadyJustified: result.ja_justificadas };
  },

  /**
   * As carteiras do administrador que não fecham consigo mesmas: uma quebra por classe
   * (decisão do usuário), com quantas carteiras, de quando a quando e a diferença refeita pelo
   * cabeçalho (ativos + a receber − a pagar − PL).
   */
  async syncFileBreaks(by: string | null, now = new Date()) {
    const [rows, classes] = await Promise.all([
      repository.inconsistentPortfolios(),
      repository.classes(),
    ]);
    const byClass = new Map<string, typeof rows>();
    for (const row of rows) byClass.set(row.classId, [...(byClass.get(row.classId) ?? []), row]);
    let opened = 0;
    let updated = 0;
    for (const [classId, list] of byClass) {
      const label = classes.find((c) => c.classId === classId);
      if (!label) continue;
      const gap = (r: (typeof list)[number]) =>
        Math.round((r.totalAssets + r.receivables - r.payables - r.netAssets) * 100) / 100;
      const last = list[list.length - 1];
      const computed: ComputedBreak = {
        kind: FILE_BREAK,
        key: FILE_BREAK,
        instrumentId: null,
        label: `${list.length} carteira(s), de ${br(list[0].date)} a ${br(last.date)}`,
        unit: 'valor',
        book: null,
        administrator: null,
        difference: gap(last),
        financialImpact: gap(last),
      };
      const justified = await repository.justifiedBreaks(classId);
      if (
        justified.some(
          (j) =>
            j.key === FILE_BREAK &&
            sameDifference(
              num(j.justifiedDifference),
              computed.difference,
              'valor',
              RECONCILIATION_POLICY,
            ),
        )
      ) {
        continue;
      }
      const applied = await repository.applyRun({
        fundId: label.fundId,
        classId,
        date: last.date,
        adminPositionId: null,
        valuationId: null,
        methodVersion: RECONCILIATION_METHOD_VERSION,
        policy: RECONCILIATION_POLICY,
        result: { conferencia: 'arquivo', carteiras: list.length },
        breaks: [
          {
            ...computed,
            occurrences: list.length,
            firstDate: list[0].date,
            details: {
              conta: 'ativos + a receber − a pagar − PL, pelo cabeçalho da carteira',
              carteiras: list.slice(-40).map((r) => ({
                data: r.date,
                fonte: r.source,
                diferenca: gap(r),
              })),
            },
          },
        ],
        resolveIds: [],
        subjectLabel: `${label.fundName} › ${label.className}`,
        kindLabels: BREAK_KIND_LABELS,
        dueDate: addBusinessDays(dayInSaoPaulo(now), 5),
        by,
        now,
      });
      opened += applied.opened;
      updated += applied.updated;
    }
    return { classes: byClass.size, portfolios: rows.length, opened, updated };
  },

  async breaks(filter: { status?: string; classId?: string; fundId?: string }) {
    const [rows, classes, pending] = await Promise.all([
      repository.listBreaks(filter),
      repository.classes(),
      pendingApprovalKeys(BREAK_JUSTIFICATION),
    ]);
    return { rows, classes, pending };
  },

  async detail(id: string) {
    const row = await repository.findBreak(id);
    if (!row) throw notFound('Quebra', 'QUEBRA_NAO_ENCONTRADA');
    const [label, people, pending, instruments] = await Promise.all([
      repository.classLabel(row.classId),
      repository.userNames([row.causeBy, row.closedBy, ...row.events.map((e) => e.actorId)]),
      pendingApprovalKeys(BREAK_JUSTIFICATION),
      repository.instrumentNames([row.instrumentId]),
    ]);
    return {
      row,
      label,
      people,
      pendingRequestId: pending.get(justificationKey(id)) ?? null,
      instrumentName: row.instrumentId ? (instruments.get(row.instrumentId) ?? null) : null,
    };
  },

  async openBreak(id: string) {
    const row = await repository.findBreak(id);
    if (!row) throw notFound('Quebra', 'QUEBRA_NAO_ENCONTRADA');
    if (row.status !== 'aberta') {
      throw new AppError('A quebra já está fechada.', 409, { code: 'QUEBRA_FECHADA' });
    }
    return row;
  },

  /** Aponta a causa: uma pessoa diz o que é; a quebra continua aberta até sumir ou ser justificada. */
  async setCause(id: string, cause: BreakCause, note: string | null, by: string | null) {
    await this.openBreak(id);
    await repository.setCause(id, cause, note, by, new Date());
  },

  /** Registra que um chamado foi aberto com o administrador (o envio é fora da plataforma). */
  async addTicket(id: string, reference: string | null, text: string, by: string | null) {
    await this.openBreak(id);
    await repository.addEvent(id, 'chamado', text, { referencia: reference }, by, new Date());
  },

  /** Pede para aceitar a diferença: outra pessoa aprova. */
  async requestJustification(id: string, cause: BreakCause, note: string, by: string | null) {
    if (!by) throw new AppError('Não autenticado', 401, { code: 'UNAUTHENTICATED' });
    const row = await this.openBreak(id);
    const label = await repository.classLabel(row.classId);
    const unit = row.unit as BreakUnit;
    const requestId = await openApprovalRequest({
      kind: BREAK_JUSTIFICATION,
      subjectType: 'quebra',
      subjectId: id,
      subjectLabel: `${label?.fundName ?? 'Fundo'} › ${label?.className ?? 'classe'}: ${row.label}`,
      fundId: row.fundId,
      payload: { break_id: id, cause, difference: num(row.difference) },
      before: {
        itens: [
          {
            rotulo: 'Quebra',
            valor: BREAK_KIND_LABELS[row.kind as keyof typeof BREAK_KIND_LABELS] ?? row.kind,
          },
          { rotulo: 'Livro', valor: show(num(row.book), unit) },
          { rotulo: 'Administrador', valor: show(num(row.administrator), unit) },
          { rotulo: 'Diferença', valor: show(num(row.difference), unit) },
          { rotulo: 'Em reais', valor: brl(num(row.financialImpact)) },
          {
            rotulo: 'Aberta desde',
            valor: br(row.firstDate.toISOString().slice(0, 10)),
          },
          { rotulo: 'Causa apontada', valor: BREAK_CAUSE_LABELS[cause] },
        ],
      },
      after: {
        efeito:
          'A diferença fica aceita como está: a quebra fecha como justificada, com a causa e o motivo, e não reabre enquanto o valor for o mesmo. Nenhum lançamento entra no livro.',
      },
      reason: note,
      requestedBy: by,
      openKey: justificationKey(id),
    });
    await repository.addEvent(
      id,
      'pedido_de_justificativa',
      note,
      { causa: cause, pedido_id: requestId },
      by,
      new Date(),
    );
    return { requestId };
  },

  /** A carteira do administrador de um dia contra a anterior que existe: para investigar. */
  async investigation(classId: string, date: string | null) {
    const label = await repository.classLabel(classId);
    if (!label) throw notFound('Classe', 'CLASSE_NAO_ENCONTRADA');
    const dates = await repository.portfolioDates(classId, 400);
    const chosen = date ?? dates[0] ?? null;
    if (!chosen) {
      throw new AppError('Esta classe não tem carteira do administrador.', 404, {
        code: 'SEM_CARTEIRA_DO_ADMINISTRADOR',
      });
    }
    const current = await repository.adminPortfolioAt(classId, chosen);
    if (!current) {
      throw new AppError(`Não há carteira do administrador em ${br(chosen)}.`, 404, {
        code: 'SEM_CARTEIRA_DO_ADMINISTRADOR',
      });
    }
    const previous = await repository.previousAdminPortfolio(classId, chosen);
    if (!previous) return { label, dates, current, previous: null };
    // O emissor que o arquivo não traz vem do cadastro: é o que deixa ver a troca de código.
    const issuers = await repository.instrumentIssuers(
      [...previous.lines, ...current.lines].map((l) => l.instrumentId),
    );
    const withIssuer = <T extends typeof current>(portfolio: T): T => ({
      ...portfolio,
      lines: portfolio.lines.map((l) => ({
        ...l,
        issuerCnpj: l.issuerCnpj ?? (l.instrumentId ? (issuers.get(l.instrumentId) ?? null) : null),
      })),
    });
    const compared = compareDays(withIssuer(previous), withIssuer(current));
    const names = await repository.instrumentNames(compared.map((r) => r.instrumentId));
    // O nome é o do cadastro; o do arquivo fica só quando a linha não tem instrumento.
    const rows = compared.map((r) => ({
      ...r,
      fileLabel: r.label,
      label: (r.instrumentId ? names.get(r.instrumentId) : null) ?? r.label,
    }));
    const totals = bridge(previous, current, rows);
    const apart = businessDaysBetween(previous.date, current.date);
    return {
      label,
      dates,
      current,
      previous,
      rows,
      names,
      totals,
      provisions: provisionBalances(previous, current),
      businessDaysApart: apart,
      suggestions: suggest(previous, current, rows, totals, RECONCILIATION_POLICY, apart),
    };
  },
};

/** O executor do pedido de justificativa, registrado no `app.ts`. */
export const breakJustificationExecutor: ApprovalExecutor = {
  kind: BREAK_JUSTIFICATION,
  label: 'Justificativa de quebra',
  capability: 'reconciliar',
  whereToSee: (request) => `/operacao/backoffice/reconciliacao?quebra=${request.subjectId}`,
  async execute(request) {
    const payload = request.payload as { break_id: string; cause: string };
    const row = await repository.findBreak(payload.break_id);
    if (!row) throw notFound('Quebra', 'QUEBRA_NAO_ENCONTRADA');
    // Confere de novo: a quebra pode ter sumido ou mudado de valor desde o pedido.
    if (row.status !== 'aberta') {
      throw new AppError('A quebra já está fechada.', 409, { code: 'QUEBRA_FECHADA' });
    }
    await repository.justify({
      id: row.id,
      cause: payload.cause,
      note: request.reason,
      difference: num(row.difference),
      requestedBy: request.requestedBy,
      approvedBy: request.approvedBy,
      now: new Date(),
    });
    return { quebra_id: row.id, causa: payload.cause, diferenca: num(row.difference) };
  },
};
