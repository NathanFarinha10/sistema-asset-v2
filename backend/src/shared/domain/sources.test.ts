import { describe, expect, it } from 'vitest';

import { isValidArea } from './areas';
import { DATA_SOURCES, IDENTIFIER_KINDS } from './identity/types';
import { sourceById, sourceName, SOURCES } from './sources';

describe('catálogo de fontes', () => {
  it('cada fonte tem id único e uma área dona que existe', () => {
    const ids = SOURCES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(SOURCES.every((s) => isValidArea(s.ownerArea))).toBe(true);
  });

  it('toda fonte que grava identificador ou campo no cadastro tem contrato', () => {
    for (const id of DATA_SOURCES) expect(sourceById(id)?.status).toBe('em_uso');
  });

  it('fonte em uso declara leiaute, entrada e precedência; a prevista diz que não há leitor', () => {
    for (const source of SOURCES) {
      if (source.status === 'em_uso') {
        expect(source.layout.length).toBeGreaterThan(10);
        expect(source.precedence.length).toBeGreaterThan(0);
      } else {
        expect(source.entry).toBe('Ainda não há leitor.');
        expect(source.health).toBe('nenhuma');
      }
    }
  });

  it('só usa tipos de identificador que existem', () => {
    const kinds: readonly string[] = IDENTIFIER_KINDS;
    for (const source of SOURCES) {
      expect(source.identifierKinds.every((kind) => kinds.includes(kind))).toBe(true);
    }
  });

  it('nomeia a fonte, e devolve o id quando ela não está no catálogo', () => {
    expect(sourceName('xml_anbima')).toBe('XML ANBIMA do administrador');
    expect(sourceName('fonte_que_nao_existe')).toBe('fonte_que_nao_existe');
  });
});
