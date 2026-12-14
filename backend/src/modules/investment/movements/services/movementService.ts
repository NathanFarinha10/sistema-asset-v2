import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/movementRepository';
import type { CreateBoletaBody, ListMovementsQuery } from '../schemas/movementSchemas';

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
  async createBoleta(body: CreateBoletaBody, userId: string, now: Date) {
    if (body.data_operacao > dayInSaoPaulo(now)) {
      reject('A data da operação não pode ser futura.', 'DATA_FUTURA');
    }
    const fundClass = await repository.findClass(body.classe_id);
    if (!fundClass) reject('Classe não encontrada.', 'CLASSE_NAO_ENCONTRADA', 404);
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

  async cancelBoleta(id: string, reason: string, userId: string, now: Date) {
    const boleta = await repository.findBoleta(id);
    if (!boleta) reject('Boleta não encontrada.', 'BOLETA_NAO_ENCONTRADA', 404);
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

  list(query: ListMovementsQuery) {
    return repository.listMovements({
      fundId: query.fundo_id,
      classId: query.classe_id,
      instrumentId: query.instrumento_id,
      from: query.de,
      to: query.ate,
      kind: query.sentido,
      includeAnnulled: query.anuladas === 'true',
    });
  },

  async annul(id: string, reason: string, userId: string, now: Date) {
    const movement = await repository.findMovement(id);
    if (!movement) reject('Movimentação não encontrada.', 'MOVIMENTACAO_NAO_ENCONTRADA', 404);
    if (movement.annulledAt) reject('Esta movimentação já foi anulada.', 'JA_ANULADA', 409);
    if ((await repository.annulMovement(id, userId, reason, now)) !== 1) {
      reject('A movimentação mudou de situação. Atualize a tela.', 'MOVIMENTACAO_MUDOU', 409);
    }
    return { anulada: true };
  },
};
