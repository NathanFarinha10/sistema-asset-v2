import { describe, expect, it } from 'vitest';

import {
  documentStandings,
  isCurrentStanding,
  validityOf,
  type StandingDocument,
} from './fundDocuments';

const TODAY = '2026-12-17';

let seq = 0;
const doc = (over: Partial<StandingDocument>): StandingDocument => {
  seq += 1;
  return {
    id: `d${seq}`,
    group: 'gestao',
    type: 'regulamento',
    title: 'Regulamento',
    counterparty: null,
    refDate: '2026-01-10',
    validTo: null,
    createdAt: `2026-01-10T12:00:0${seq % 10}.000Z`,
    withdrawn: false,
    ...over,
  };
};

const standing = (docs: StandingDocument[], id: string) => documentStandings(docs, TODAY).get(id);

describe('a validade do documento', () => {
  it('sem validade, vigente, a vencer em 30 dias e vencido', () => {
    expect(validityOf(null, TODAY)).toBe('sem_validade');
    expect(validityOf('2027-06-30', TODAY)).toBe('vigente');
    expect(validityOf('2027-01-16', TODAY)).toBe('a_vencer');
    expect(validityOf('2026-12-17', TODAY)).toBe('a_vencer');
    expect(validityOf('2026-12-16', TODAY)).toBe('vencido');
  });
});

describe('a situação de cada documento do fundo', () => {
  it('a versão mais nova de cada tipo vale; a anterior vira substituída', () => {
    const old = doc({ refDate: '2024-03-01' });
    const current = doc({ refDate: '2026-02-01' });
    expect(standing([old, current], current.id)).toBe('sem_validade');
    expect(standing([old, current], old.id)).toBe('substituido');
  });

  it('no mesmo dia, vale o guardado por último', () => {
    const first = doc({ refDate: '2026-05-05', createdAt: '2026-05-05T10:00:00.000Z' });
    const second = doc({ refDate: '2026-05-05', createdAt: '2026-05-05T11:00:00.000Z' });
    expect(standing([first, second], second.id)).toBe('sem_validade');
    expect(standing([first, second], first.id)).toBe('substituido');
  });

  it('tipos diferentes não se substituem', () => {
    const regulation = doc({ type: 'regulamento', refDate: '2024-01-01' });
    const policy = doc({ type: 'politica', title: 'Política de risco', refDate: '2026-01-01' });
    expect(standing([regulation, policy], regulation.id)).toBe('sem_validade');
    expect(standing([regulation, policy], policy.id)).toBe('sem_validade');
  });

  it('o contrato é por contraparte: o do mesmo prestador substitui, o de outro não', () => {
    const a1 = doc({ type: 'contrato_custodia', counterparty: 'Banco A', refDate: '2024-01-01' });
    const a2 = doc({ type: 'contrato_custodia', counterparty: 'banco a ', refDate: '2026-01-01' });
    const b = doc({ type: 'contrato_custodia', counterparty: 'Banco B', refDate: '2025-01-01' });
    const all = [a1, a2, b];
    expect(standing(all, a1.id)).toBe('substituido');
    expect(standing(all, a2.id)).toBe('sem_validade');
    expect(standing(all, b.id)).toBe('sem_validade');
  });

  it('"outro documento" e "outro contrato" valem um por título', () => {
    const a = doc({ type: 'outro_documento', title: 'Nota A', refDate: '2025-01-01' });
    const b = doc({ type: 'outro_documento', title: 'Nota B', refDate: '2026-01-01' });
    expect(standing([a, b], a.id)).toBe('sem_validade');
    expect(standing([a, b], b.id)).toBe('sem_validade');
  });

  it('o comunicado é um fato com data: nunca vale nem é substituído', () => {
    const a = doc({ group: 'comunicado', type: 'fato_relevante', refDate: '2025-01-01' });
    const b = doc({ group: 'comunicado', type: 'fato_relevante', refDate: '2026-01-01' });
    expect(standing([a, b], a.id)).toBe('publicado');
    expect(standing([a, b], b.id)).toBe('publicado');
  });

  it('o retirado não vale e não substitui ninguém', () => {
    const old = doc({ refDate: '2024-03-01' });
    const withdrawn = doc({ refDate: '2026-02-01', withdrawn: true });
    expect(standing([old, withdrawn], withdrawn.id)).toBe('retirado');
    expect(standing([old, withdrawn], old.id)).toBe('sem_validade');
  });

  it('a validade da versão que vale: vigente, a vencer e vencido', () => {
    const ok = doc({ type: 'contrato_gestao', validTo: '2027-12-31' });
    const soon = doc({ type: 'contrato_custodia', validTo: '2027-01-05' });
    const expired = doc({ type: 'contrato_distribuicao', validTo: '2026-11-30' });
    const all = [ok, soon, expired];
    expect(standing(all, ok.id)).toBe('vigente');
    expect(standing(all, soon.id)).toBe('a_vencer');
    expect(standing(all, expired.id)).toBe('vencido');
  });

  it('o vencido sem versão nova continua sendo o da vez, só que vencido', () => {
    const expired = doc({ type: 'contrato_gestao', validTo: '2026-01-31' });
    expect(standing([expired], expired.id)).toBe('vencido');
  });

  it('só vale para o Cadastro o vigente, o a vencer e o sem validade', () => {
    expect(isCurrentStanding('vigente')).toBe(true);
    expect(isCurrentStanding('a_vencer')).toBe(true);
    expect(isCurrentStanding('sem_validade')).toBe(true);
    for (const s of ['vencido', 'substituido', 'retirado', 'publicado'] as const) {
      expect(isCurrentStanding(s)).toBe(false);
    }
  });
});
