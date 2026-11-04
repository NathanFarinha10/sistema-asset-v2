import { describe, expect, it } from 'vitest';

import {
  formatBytes,
  parseIngestionState,
  toFilesApiQuery,
  withIngestionState,
} from '../../utils/ingestionQuery';

const ID = '2c0ad88a-4709-4b78-a57f-e43fdb317eba';

describe('estado da Ingestão na URL', () => {
  it('lê busca, filtro, arquivo aberto, carteira aberta e o fluxo de envio', () => {
    const state = parseIngestionState(
      new URLSearchParams(`busca= brave &filtro=recusado&arquivo=${ID}&carteira=${ID}&envio=1`)
    );
    expect(state).toEqual({
      search: 'brave',
      filter: 'recusado',
      fileId: ID,
      positionId: ID,
      sending: true,
    });
  });

  it('valor inválido é ignorado, nunca erro na tela', () => {
    expect(
      parseIngestionState(new URLSearchParams('filtro=qualquer&arquivo=nao-e-uuid&envio=sim'))
    ).toEqual({ search: '', filter: 'todos', fileId: null, positionId: null, sending: false });
  });

  it('mudar o estado preserva o resto da URL e limpa o que volta ao padrão', () => {
    const next = withIngestionState(new URLSearchParams(`data=2026-09-30&arquivo=${ID}`), {
      filter: 'todos',
      fileId: null,
      sending: true,
    });
    expect(next.toString()).toBe('data=2026-09-30&envio=1');
  });

  it('a API recebe só busca e filtro', () => {
    const query = toFilesApiQuery({
      search: 'dama',
      filter: 'com_achado',
      fileId: ID,
      positionId: null,
      sending: true,
    });
    expect(query.toString()).toBe('busca=dama&filtro=com_achado');
  });

  it('tamanho legível', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2982)).toBe('2,9 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
  });
});
