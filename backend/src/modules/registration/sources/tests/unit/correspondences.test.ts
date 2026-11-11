import { describe, expect, it } from 'vitest';

import {
  correspondencePage,
  lineOrderOf,
  parseLineIdentifier,
  type Correspondence,
} from '../../utils/correspondences';

const row = (over: Partial<Correspondence>): Correspondence => ({
  id: 'r',
  entityType: 'instrumento',
  entityId: 'i-1',
  entityName: 'CRI YES Jundiaí II',
  kind: 'isin',
  value: 'BRIMWLCRICW3',
  source: 'xml_anbima',
  firstSeenOn: null,
  lastSeenOn: null,
  validFrom: new Date('2026-11-04'),
  ...over,
});

// O CRI YES Jundiaí II do pacote cadastro-mestre: o XML traz o ISIN, a memória só o código.
const rows = [
  row({ id: 'a', kind: 'cetip', value: '22G0893940', source: 'memoria_de_calculo' }),
  row({ id: 'b' }),
  row({
    id: 'c',
    entityType: 'classe',
    entityId: 'c-1',
    entityName: 'FII HIGH › Subordinada',
    kind: 'rotulo_fonte',
    value: 'FII HIGH SUB',
    source: 'xml_anbima',
  }),
  row({
    id: 'd',
    entityType: 'fundo',
    entityId: 'f-1',
    entityName: 'Real Estate Related FIDC',
    kind: 'rotulo_fonte',
    value: 'FIDC HIGH SUB',
    source: 'xml_anbima',
  }),
];

const all = { page: 1, perPage: 50 };

describe('tabela de correspondência', () => {
  it('ordena pela entidade e, nela, do identificador mais forte ao mais fraco', () => {
    expect(correspondencePage(rows, all).items.map((r) => r.id)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('acha pelo código de qualquer fonte, sem diferenciar caixa nem acento', () => {
    expect(
      correspondencePage(rows, { ...all, search: '22g0893940' }).items.map((r) => r.id),
    ).toEqual(['a']);
    expect(correspondencePage(rows, { ...all, search: 'jundiai' }).total).toBe(2);
    expect(correspondencePage(rows, { ...all, search: 'fidc high sub' }).items[0].entityName).toBe(
      'Real Estate Related FIDC',
    );
  });

  it('conta por fonte no recorte da busca, antes do filtro de fonte', () => {
    const page = correspondencePage(rows, { ...all, source: 'memoria_de_calculo' });
    expect(page.items.map((r) => r.id)).toEqual(['a']);
    expect(page.bySource).toEqual({ memoria_de_calculo: 1, xml_anbima: 3 });
  });

  it('filtra por tipo de entidade e de identificador, e pagina', () => {
    expect(correspondencePage(rows, { ...all, entityType: 'classe' }).total).toBe(1);
    expect(correspondencePage(rows, { ...all, kind: 'rotulo_fonte' }).total).toBe(2);
    const second = correspondencePage(rows, { page: 2, perPage: 3 });
    expect(second.items.map((r) => r.id)).toEqual(['d']);
    expect(second.totalPages).toBe(2);
  });

  it('lê a posição da linha no caminho que o leitor relata', () => {
    expect(lineOrderOf('fundo[217]/linha[19]')).toBe(19);
    expect(lineOrderOf('fundo[2]')).toBeNull();
    expect(lineOrderOf(undefined)).toBeNull();
  });
});

describe('identificador da linha sem par', () => {
  it('separa o tipo do valor no primeiro dois-pontos', () => {
    expect(parseLineIdentifier('cetip:22G0893940')).toEqual({ kind: 'cetip', value: '22G0893940' });
    expect(parseLineIdentifier('rotulo_fonte:FII HIGH: Sênior 5')).toEqual({
      kind: 'rotulo_fonte',
      value: 'FII HIGH: Sênior 5',
    });
    expect(parseLineIdentifier('semtipo')).toBeNull();
    expect(parseLineIdentifier(null)).toBeNull();
  });
});
