import { describe, expect, it } from 'vitest';

import {
  summarizeRelations,
  type EngineInteractionInput,
  type EnginePartyInput,
} from '../../utils/relationEngine';

const now = new Date('2026-12-09T15:00:00.000Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

const party = (over: Partial<EnginePartyInput> & { id: string }): EnginePartyInput => ({
  stage: 'inicio',
  playerType: 'investidor',
  institutionTypes: [],
  areas: [],
  classification: null,
  createdAt: daysAgo(5),
  closedAt: null,
  registeredAt: null,
  relationshipStatus: null,
  lastInteractionAt: null,
  ...over,
});

describe('painel de Relações com Investidores', () => {
  it('conta as abertas por etapa e as fechadas à parte', () => {
    const s = summarizeRelations(
      [
        party({ id: 'a', stage: 'inicio' }),
        party({ id: 'b', stage: 'follow_up' }),
        party({ id: 'c', stage: 'follow_up' }),
        party({ id: 'd', stage: 'fechada', closedAt: daysAgo(10) }),
      ],
      [],
      now,
    );
    expect(s.open).toEqual({ count: 3 });
    expect(s.byStage.find((e) => e.stage === 'follow_up')).toMatchObject({ count: 2 });
    expect(s.won.count).toBe(1);
  });

  it('conversão e ciclo só olham o que se encerrou nos últimos 12 meses', () => {
    const s = summarizeRelations(
      [
        party({ id: 'a', stage: 'fechada', createdAt: daysAgo(100), closedAt: daysAgo(40) }),
        party({ id: 'b', stage: 'fechada', createdAt: daysAgo(80), closedAt: daysAgo(20) }),
        party({ id: 'c', stage: 'perdida', createdAt: daysAgo(90), closedAt: daysAgo(30) }),
        party({ id: 'd', stage: 'perdida', createdAt: daysAgo(900), closedAt: daysAgo(500) }),
      ],
      [],
      now,
    );
    expect(s.closedInWindow).toEqual({ won: 2, lost: 1 });
    expect(s.conversionPct).toBeCloseTo(66.67, 1);
    // (100−40 = 60) e (80−20 = 60)
    expect(s.cycleDays).toBe(60);
  });

  it('sem encerramentos a conversão e o ciclo são nulos, não zero', () => {
    const s = summarizeRelations([party({ id: 'a' })], [], now);
    expect(s.conversionPct).toBeNull();
    expect(s.cycleDays).toBeNull();
  });

  it('parada é a aberta sem interação há mais de 30 dias, a mais antiga primeiro', () => {
    const s = summarizeRelations(
      [
        party({ id: 'nova', createdAt: daysAgo(10) }),
        party({ id: 'velha', createdAt: daysAgo(120), lastInteractionAt: daysAgo(45) }),
        party({ id: 'nunca', createdAt: daysAgo(60), lastInteractionAt: null }),
        party({ id: 'ativa', createdAt: daysAgo(200), lastInteractionAt: daysAgo(3) }),
        party({ id: 'fechada', stage: 'fechada', createdAt: daysAgo(300), closedAt: daysAgo(100) }),
      ],
      [],
      now,
    );
    expect(s.stale.ids).toEqual(['nunca', 'velha']);
    expect(s.stale.count).toBe(2);
  });

  it('quem entrou direto no cadastro não conta no funil nem na conversão', () => {
    const s = summarizeRelations(
      [
        party({ id: 'a', stage: 'inicio' }),
        party({
          id: 'direta',
          stage: null,
          registeredAt: daysAgo(20),
          relationshipStatus: 'ativo',
        }),
      ],
      [],
      now,
    );
    expect(s.open).toEqual({ count: 1 });
    expect(s.stale.ids).not.toContain('direta');
    expect(s.total).toBe(2);
  });

  it('conta cada cadastro por tipo, separando ativas e inativas', () => {
    const registered = { registeredAt: daysAgo(30), stage: 'fechada', closedAt: daysAgo(30) };
    const s = summarizeRelations(
      [
        party({ id: 'i1', playerType: 'investidor', relationshipStatus: 'ativo', ...registered }),
        party({ id: 'i2', playerType: 'investidor', relationshipStatus: 'inativo', ...registered }),
        party({ id: 'p1', playerType: 'distribuidor', relationshipStatus: 'ativo', ...registered }),
        party({ id: 'p2', playerType: 'originador', relationshipStatus: 'ativo', ...registered }),
        party({ id: 'p3', playerType: 'prestador', relationshipStatus: 'inativo', ...registered }),
        party({ id: 'lead', playerType: 'distribuidor' }),
      ],
      [],
      now,
    );
    expect(s.registry).toEqual({
      investidores: { active: 1, inactive: 1 },
      parceiros: { active: 2, inactive: 1 },
    });
  });
  it('interações e novas relações dos últimos 30 dias', () => {
    const interactions: EngineInteractionInput[] = [
      { occurredAt: daysAgo(2) },
      { occurredAt: daysAgo(29) },
      { occurredAt: daysAgo(31) },
    ];
    const s = summarizeRelations(
      [party({ id: 'a', createdAt: daysAgo(3) }), party({ id: 'b', createdAt: daysAgo(40) })],
      interactions,
      now,
    );
    expect(s.interactionsInWindow).toBe(2);
    expect(s.newInWindow).toBe(1);
  });

  it('distribui as abertas por tipo, instituição, área e classificação', () => {
    const s = summarizeRelations(
      [
        party({
          id: 'a',
          playerType: 'distribuidor',
          institutionTypes: ['banco', 'plataforma'],
          areas: ['agro'],
          classification: 'a',
        }),
        party({ id: 'b', institutionTypes: ['banco'], areas: ['agro', 'imobiliario'] }),
        party({ id: 'c', stage: 'perdida', closedAt: daysAgo(2), institutionTypes: ['rpps'] }),
      ],
      [],
      now,
    );
    const plain = (rows: { id: string; count: number }[]) =>
      rows.map(({ id, count }) => ({ id, count }));
    expect(plain(s.byPlayerType)).toEqual([
      { id: 'distribuidor', count: 1 },
      { id: 'investidor', count: 1 },
    ]);
    expect(s.byInstitution[0]).toMatchObject({ id: 'banco', count: 2 });
    expect(s.byInstitution.some((i) => i.id === 'rpps')).toBe(false);
    expect(s.byArea[0]).toMatchObject({ id: 'agro', count: 2 });
    expect(plain(s.byClassification)).toEqual([
      { id: 'a', count: 1 },
      { id: 'sem', count: 1 },
    ]);
  });

  it('cada distribuição traz a participação de cada item na soma, em %', () => {
    const s = summarizeRelations(
      [
        party({ id: 'a', institutionTypes: ['banco', 'plataforma'] }),
        party({ id: 'b', institutionTypes: ['banco'] }),
      ],
      [],
      now,
    );
    // Três marcações no total: banco 2 de 3, plataforma 1 de 3.
    expect(s.byInstitution[0].sharePct).toBeCloseTo(66.67, 1);
    expect(s.byInstitution[1].sharePct).toBeCloseTo(33.33, 1);
  });
});
