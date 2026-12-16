import { fundIdsInScope } from '@shared/database/managerScope';
import { DATA_SOURCES, type DataSource } from '@shared/domain/identity';
import {
  fundAllowed,
  FUND_OUT_OF_SCOPE_MESSAGE,
  type ManagerScope,
} from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/lineDraftRepository';
import { draftFromLine } from '../utils/lineDraft';

const isDataSource = (value: string): value is DataSource =>
  (DATA_SOURCES as readonly string[]).includes(value);

/**
 * O rascunho do "Novo instrumento" a partir da linha sem par de uma carteira: a pendência
 * "Papel do arquivo sem cadastro" abre o formulário já preenchido com o que o arquivo trouxe.
 *
 * Escopo por gestora: a linha é da carteira de um fundo, e o rascunho mostra o fundo, a data e o
 * valor da posição. Só quem alcança o fundo a abre; carteira ainda sem fundo casado só para quem
 * vê todas (fundo sem gestora conhecida só aparece para "todas").
 */
export const lineDraftService = {
  async fromLine(positionId: string, lineOrder: number, scope: ManagerScope) {
    const line = await repository.carteiraLine(positionId, lineOrder);
    if (!line) {
      throw new AppError('Linha de carteira não encontrada.', 404, {
        code: 'LINHA_NAO_ENCONTRADA',
      });
    }
    if (!fundAllowed(await fundIdsInScope(scope), line.fundId)) {
      throw new AppError(FUND_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
    }
    const draft = draftFromLine(
      {
        block: line.block,
        description: line.description,
        code: line.code,
        isin: line.isin,
        issuerCnpj: line.issuerCnpj,
        source: isDataSource(line.source) ? line.source : 'xml_anbima',
      },
      await repository.houseClassIsins(),
    );
    return { line, draft };
  },
};
