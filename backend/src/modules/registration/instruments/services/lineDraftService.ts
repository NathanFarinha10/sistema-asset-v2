import { DATA_SOURCES, type DataSource } from '@shared/domain/identity';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/lineDraftRepository';
import { draftFromLine } from '../utils/lineDraft';

const isDataSource = (value: string): value is DataSource =>
  (DATA_SOURCES as readonly string[]).includes(value);

/**
 * O rascunho do "Novo instrumento" a partir da linha sem par de uma carteira: a pendência
 * "Papel do arquivo sem cadastro" abre o formulário já preenchido com o que o arquivo trouxe.
 */
export const lineDraftService = {
  async fromLine(positionId: string, lineOrder: number) {
    const line = await repository.carteiraLine(positionId, lineOrder);
    if (!line) {
      throw new AppError('Linha de carteira não encontrada.', 404, {
        code: 'LINHA_NAO_ENCONTRADA',
      });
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
