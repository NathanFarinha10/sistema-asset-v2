import { describe, expect, it } from 'vitest';

import {
  countOutside,
  documentStandings,
  type DocumentStanding,
  type StandingDocument,
} from './fundDocuments';
import {
  INSTRUMENT_DOCUMENT_TYPES,
  instrumentDocumentGroup,
  MANAGER_DOCUMENT_GROUP,
  MANAGER_DOCUMENT_TYPES,
} from './subjectDocuments';

const TODAY = '2026-12-17';

let seq = 0;
const doc = (over: Partial<StandingDocument>): StandingDocument => {
  seq += 1;
  return {
    id: `d${seq}`,
    group: MANAGER_DOCUMENT_GROUP,
    type: 'politica_risco',
    title: 'Política de risco',
    counterparty: null,
    refDate: '2026-01-10',
    validTo: null,
    createdAt: `2026-01-10T12:00:0${seq % 10}.000Z`,
    withdrawn: false,
    ...over,
  };
};
const standings = (docs: StandingDocument[]) => documentStandings(docs, TODAY);

describe('o vigente na gestora', () => {
  it('a versão mais nova de um tipo substitui a anterior', () => {
    const old = doc({ refDate: '2025-03-01' });
    const recent = doc({ refDate: '2026-03-01' });
    const result = standings([old, recent]);
    expect(result.get(recent.id)).toBe('sem_validade');
    expect(result.get(old.id)).toBe('substituido');
  });

  it('seguro e certidão convivem por título: cada um vale a sua versão mais nova', () => {
    const life = doc({ type: 'seguro', title: 'Seguro de vida' });
    const fire = doc({ type: 'seguro', title: 'Seguro patrimonial' });
    const result = standings([life, fire]);
    expect(result.get(life.id)).toBe('sem_validade');
    expect(result.get(fire.id)).toBe('sem_validade');
    const federal = doc({ type: 'certidao', title: 'Certidão federal' });
    const labor = doc({ type: 'certidao', title: 'Certidão trabalhista' });
    expect(standings([federal, labor]).get(federal.id)).toBe('sem_validade');
  });

  it('a versão que passou da validade é vencida, e a retirada não vale', () => {
    const expired = doc({ type: 'certidao', title: 'Certidão federal', validTo: '2026-11-01' });
    const withdrawn = doc({ type: 'codigo_etica', title: 'Código', withdrawn: true });
    const result = standings([expired, withdrawn]);
    expect(result.get(expired.id)).toBe('vencido');
    expect(result.get(withdrawn.id)).toBe('retirado');
  });
});

describe('o vigente no ativo', () => {
  const asset = (type: string, over: Partial<StandingDocument> = {}) =>
    doc({ type, group: instrumentDocumentGroup(type), title: type, ...over });

  it('ata, relatório do agente e IPTU são fatos: cada um fica publicado, sem substituir o outro', () => {
    const first = asset('ata_assembleia', { refDate: '2025-04-01' });
    const second = asset('ata_assembleia', { refDate: '2026-04-01' });
    const iptu = asset('iptu', { refDate: '2026-01-15' });
    const result = standings([first, second, iptu]);
    for (const row of [first, second, iptu]) expect(result.get(row.id)).toBe('publicado');
  });

  it('laudo e termo têm versões, e a mais nova vale', () => {
    const old = asset('laudo_avaliacao', { refDate: '2024-02-01' });
    const recent = asset('laudo_avaliacao', { refDate: '2026-02-01' });
    const result = standings([old, recent]);
    expect(result.get(recent.id)).toBe('sem_validade');
    expect(result.get(old.id)).toBe('substituido');
  });

  it('só os três fatos são comunicado; os outros tipos são de gestão', () => {
    const facts = INSTRUMENT_DOCUMENT_TYPES.filter(
      (type) => instrumentDocumentGroup(type) === 'comunicado',
    );
    expect(new Set(facts)).toEqual(
      new Set(['relatorio_agente_fiduciario', 'ata_assembleia', 'iptu']),
    );
    expect(MANAGER_DOCUMENT_TYPES).toContain('seguro');
  });
});

describe('o que ficou fora do Cadastro', () => {
  it('conta por motivo e ignora o que vale', () => {
    const list: DocumentStanding[] = [
      'vigente',
      'a_vencer',
      'sem_validade',
      'vencido',
      'substituido',
      'substituido',
      'retirado',
      'publicado',
    ];
    expect(countOutside(list)).toEqual({
      vencidos: 1,
      substituidos: 2,
      retirados: 1,
      comunicados: 1,
    });
    expect(countOutside([])).toEqual({
      vencidos: 0,
      substituidos: 0,
      retirados: 0,
      comunicados: 0,
    });
  });
});
