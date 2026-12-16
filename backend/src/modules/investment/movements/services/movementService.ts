import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { fundAllowed, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/movementRepository';
import type {
  CreateBoletaBody,
  EditBoletaBody,
  ListMovementsQuery,
} from '../schemas/movementSchemas';
import {
  boletaChanges,
  BOLETA_FIELD_LABELS,
  lockedChanges,
  type BoletaSnapshot,
} from '../utils/boletaRevision';

function reject(message: string, code: string, status = 422): never {
  throw new AppError(message, status, { code });
}

const label = (kind: 'compra' | 'venda') => (kind === 'compra' ? 'Compra' : 'Venda');

/**
 * Boletas e movimentações do fundo (adendo de 14/12/2026 ao ADR 0003). A boleta registra o que se
 * fez ou pretendia; a movimentação é o que o analista confirmou ao subir a carteira. Nenhuma das
 * duas move carteira ou caixa, e nenhuma se apaga: a boleta é cancelada e a movimentação, anulada,
 * sempre com motivo.
 */
export const movementService = {
  /**
   * Escopo por gestora: a boleta é do fundo da subclasse; fora da gestora da pessoa, 403
   * `FORA_DA_GESTORA`.
   */
  async createBoleta(scope: ManagerScope, body: CreateBoletaBody, userId: string, now: Date) {
    if (body.data_operacao > dayInSaoPaulo(now)) {
      reject('A data da operação não pode ser futura.', 'DATA_FUTURA');
    }
    const fundClass = await repository.findClass(body.classe_id);
    if (!fundClass) reject('Subclasse não encontrada.', 'CLASSE_NAO_ENCONTRADA', 404);
    await assertFundsInScope(scope, [fundClass.fundId]);
    const instrument = await repository.findInstrument(body.instrumento_id);
    if (!instrument) reject('Ativo não encontrado no cadastro.', 'ATIVO_NAO_ENCONTRADO', 404);
    const name = instrument.versions[0]?.name ?? 'ativo';
    const created = await repository.createBoleta({
      fundId: fundClass.fundId,
      classId: body.classe_id,
      kind: body.tipo,
      tradeDate: new Date(`${body.data_operacao}T00:00:00.000Z`),
      settlementDate: body.data_liquidacao
        ? new Date(`${body.data_liquidacao}T00:00:00.000Z`)
        : null,
      instrumentId: body.instrumento_id,
      quantity: body.quantidade,
      unitPrice: body.preco,
      costs: body.custos,
      description: body.descricao || `${label(body.tipo)} de ${name}`,
      counterparty: body.contraparte ?? null,
      source: 'manual',
      sourceRef: { documento: body.documento },
      status: 'registrada',
      recordedBy: userId,
    });
    return { id: created.id };
  },

  /**
   * Corrige uma boleta registrada: o que mudou, com motivo, e a revisão guarda o antes e o depois.
   * A boleta cumprida por uma movimentação ou cancelada não se edita; a que uma operação da esteira
   * já usa não muda de tipo, de subclasse nem de ativo.
   */
  async editBoleta(
    scope: ManagerScope,
    id: string,
    body: EditBoletaBody,
    userId: string,
    now: Date,
  ) {
    const boleta = await repository.findBoletaForEdit(id);
    if (!boleta) reject('Boleta não encontrada.', 'BOLETA_NAO_ENCONTRADA', 404);
    await assertFundsInScope(scope, [boleta.fundId]);
    if (boleta.status === 'cancelada') {
      reject('Uma boleta cancelada não se edita.', 'BOLETA_CANCELADA', 409);
    }
    if (boleta.status === 'cumprida') {
      reject(
        'Esta boleta foi cumprida por uma movimentação: anule a movimentação para poder editá-la.',
        'BOLETA_CUMPRIDA',
        409,
      );
    }

    const ref = (boleta.sourceRef ?? {}) as { documento?: BoletaSnapshot['documento'] };
    const before: BoletaSnapshot = {
      tipo: boleta.kind as BoletaSnapshot['tipo'],
      data_operacao: boleta.tradeDate.toISOString().slice(0, 10),
      data_liquidacao: boleta.settlementDate?.toISOString().slice(0, 10) ?? null,
      classe_id: boleta.classId,
      instrumento_id: boleta.instrumentId,
      quantidade: Number(boleta.quantity.toString()),
      preco: Number(boleta.unitPrice.toString()),
      custos: Number(boleta.costs.toString()),
      contraparte: boleta.counterparty,
      descricao: boleta.description,
      documento: ref.documento ?? null,
    };
    const after: BoletaSnapshot = {
      tipo: body.tipo ?? before.tipo,
      data_operacao: body.data_operacao ?? before.data_operacao,
      data_liquidacao:
        body.data_liquidacao === undefined ? before.data_liquidacao : body.data_liquidacao,
      classe_id: body.classe_id ?? before.classe_id,
      instrumento_id: body.instrumento_id ?? before.instrumento_id,
      quantidade: body.quantidade ?? before.quantidade,
      preco: body.preco ?? before.preco,
      custos: body.custos ?? before.custos,
      contraparte: body.contraparte === undefined ? before.contraparte : body.contraparte,
      descricao: body.descricao ?? before.descricao,
      documento: body.documento
        ? {
            tipo: body.documento.tipo,
            numero: body.documento.numero ?? null,
            observacao: body.documento.observacao ?? null,
          }
        : before.documento,
    };

    const changes = boletaChanges(before, after);
    if (changes.fields.length === 0) {
      reject('Nada mudou: a boleta já está assim.', 'SEM_ALTERACAO', 422);
    }
    if (after.data_operacao > dayInSaoPaulo(now)) {
      reject('A data da operação não pode ser futura.', 'DATA_FUTURA');
    }
    if (after.data_liquidacao && after.data_liquidacao < after.data_operacao) {
      reject('A liquidação não pode ser antes da operação.', 'LIQUIDACAO_ANTES_DA_OPERACAO');
    }
    if (boleta.booking) {
      const locked = lockedChanges(changes.fields);
      if (locked.length > 0) {
        reject(
          `A boleta já explica uma operação da esteira: ${locked
            .map((f) => BOLETA_FIELD_LABELS[f].toLowerCase())
            .join(', ')} não mudam.`,
          'BOLETA_LIGADA',
          409,
        );
      }
    }

    let fundId = boleta.fundId;
    if (changes.fields.includes('classe_id')) {
      const fundClass = await repository.findClass(after.classe_id);
      if (!fundClass) reject('Subclasse não encontrada.', 'CLASSE_NAO_ENCONTRADA', 404);
      // Mudar a boleta de subclasse não a leva para um fundo de fora da gestora da pessoa.
      await assertFundsInScope(scope, [fundClass.fundId]);
      fundId = fundClass.fundId;
    }
    if (changes.fields.includes('instrumento_id')) {
      if (!(await repository.findInstrument(after.instrumento_id))) {
        reject('Ativo não encontrado no cadastro.', 'ATIVO_NAO_ENCONTRADO', 404);
      }
    }

    const saved = await repository.reviseBoleta(
      id,
      {
        fundId,
        classId: after.classe_id,
        kind: after.tipo,
        tradeDate: new Date(`${after.data_operacao}T00:00:00.000Z`),
        settlementDate: after.data_liquidacao
          ? new Date(`${after.data_liquidacao}T00:00:00.000Z`)
          : null,
        instrumentId: after.instrumento_id,
        quantity: after.quantidade,
        unitPrice: after.preco,
        costs: after.custos,
        counterparty: after.contraparte,
        description: after.descricao,
        sourceRef: { ...ref, documento: after.documento },
      },
      { before: changes.before, after: changes.after, reason: body.motivo },
      userId,
      now,
    );
    if (!saved) reject('A boleta mudou de situação. Atualize a tela.', 'BOLETA_MUDOU', 409);
    return { campos: changes.fields };
  },

  async revisions(scope: ManagerScope, id: string) {
    const boleta = await repository.findBoleta(id);
    if (!boleta) reject('Boleta não encontrada.', 'BOLETA_NAO_ENCONTRADA', 404);
    await assertFundsInScope(scope, [boleta.fundId]);
    return repository.listRevisions(id);
  },

  async cancelBoleta(scope: ManagerScope, id: string, reason: string, userId: string, now: Date) {
    const boleta = await repository.findBoleta(id);
    if (!boleta) reject('Boleta não encontrada.', 'BOLETA_NAO_ENCONTRADA', 404);
    await assertFundsInScope(scope, [boleta.fundId]);
    if (boleta.status === 'cancelada') {
      reject('Esta boleta já foi cancelada.', 'BOLETA_CANCELADA', 409);
    }
    if (boleta.status === 'cumprida') {
      reject(
        'Esta boleta foi cumprida por uma movimentação: anule a movimentação para liberá-la.',
        'BOLETA_CUMPRIDA',
        409,
      );
    }
    if (!(await repository.cancelBoleta(id, userId, reason, now))) {
      reject('A boleta mudou de situação. Atualize a tela.', 'BOLETA_MUDOU', 409);
    }
    return { cancelada: true };
  },

  /**
   * O histórico de movimentações. Escopo por gestora: só as dos fundos da pessoa. Com `fundo_id`, o
   * fundo de fora é recusado na rota (403); aqui, por segurança, ele resultaria em lista vazia.
   */
  async list(scope: ManagerScope, query: ListMovementsQuery) {
    const allowed = await fundIdsInScope(scope);
    let fundIds: string[] | undefined;
    if (query.fundo_id) {
      fundIds = fundAllowed(allowed, query.fundo_id) ? [query.fundo_id] : [];
    } else if (allowed) {
      fundIds = [...allowed];
    }
    return repository.listMovements({
      fundIds,
      classId: query.classe_id,
      instrumentId: query.instrumento_id,
      from: query.de,
      to: query.ate,
      kind: query.sentido,
      includeAnnulled: query.anuladas === 'true',
    });
  },

  async annul(scope: ManagerScope, id: string, reason: string, userId: string, now: Date) {
    const movement = await repository.findMovement(id);
    if (!movement) reject('Movimentação não encontrada.', 'MOVIMENTACAO_NAO_ENCONTRADA', 404);
    await assertFundsInScope(scope, [movement.fundId]);
    if (movement.annulledAt) reject('Esta movimentação já foi anulada.', 'JA_ANULADA', 409);
    if ((await repository.annulMovement(id, userId, reason, now)) !== 1) {
      reject('A movimentação mudou de situação. Atualize a tela.', 'MOVIMENTACAO_MUDOU', 409);
    }
    return { anulada: true };
  },
};
