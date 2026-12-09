import { describe, expect, it } from 'vitest';

import { planFromExport } from '../../services/initialLoadService';
import type { InitialLoadPlan, PlannedInstrument } from '../../utils/initialLoad';
import { toInitialLoadRows } from '../../utils/loadRows';

const KNOWN_AT = new Date('2026-11-04T13:00:00.000Z');

const counter = () => {
  let next = 0;
  return () => `id-${++next}`;
};

const instrument = (overrides: Partial<PlannedInstrument>): PlannedInstrument => ({
  legacyId: 'legacy-1',
  legacyName: 'HABT11',
  name: 'HABT11',
  category: 'cota_fundo',
  mold: 'cota_de_fundo',
  issuerCnpj: null,
  issuerSource: 'sistema_anterior',
  identifiers: [
    {
      kind: 'isin',
      value: 'BRHABTCTF001',
      source: 'xml_anbima',
      firstSeen: '2026-05-04',
      lastSeen: '2026-08-25',
    },
    {
      kind: 'ticker',
      value: 'HABT11',
      source: 'memoria_de_calculo',
      firstSeen: '2021-05-31',
      lastSeen: '2026-09-24',
    },
  ],
  provenance: { source: 'sistema_anterior', createdAt: '2026-11-03T18:47:45.045Z', author: null },
  ...overrides,
});

const plan = (overrides: Partial<InitialLoadPlan>): InitialLoadPlan => ({
  instruments: [],
  cashOperations: [],
  sharedCodes: [],
  unionProposals: [],
  pendencies: [],
  ...overrides,
});

describe('linhas da carga inicial', () => {
  it('o instrumento vale desde a primeira aparição e é conhecido no momento da carga', () => {
    const rows = toInitialLoadRows(plan({ instruments: [instrument({})] }), {
      knownAt: KNOWN_AT,
      newId: counter(),
    });
    expect(rows.instruments).toEqual([
      { id: 'id-1', legacyId: 'legacy-1', createdAt: new Date('2026-11-03T18:47:45.045Z') },
    ]);
    const [version] = rows.versions;
    expect(version.validFrom).toEqual(new Date('2021-05-31T00:00:00.000Z'));
    expect(version.knownFrom).toEqual(KNOWN_AT);
    expect(version.validTo).toBeNull();
    expect(version.knownTo).toBeNull();
    expect(
      rows.identifiers.map((i) => [
        i.kind,
        i.value,
        i.instrumentId,
        i.validFrom.toISOString().slice(0, 10),
      ]),
    ).toEqual([
      ['isin', 'BRHABTCTF001', 'id-1', '2026-05-04'],
      ['ticker', 'HABT11', 'id-1', '2021-05-31'],
    ]);
  });

  it('cada campo guarda a fonte; nome gerado na carga não passa por nome do sistema anterior', () => {
    const rows = toInitialLoadRows(
      plan({
        instruments: [
          instrument({
            legacyName: '100000 (compromissada)',
            name: 'LTN (BRSTNCLTN8L4)',
            category: 'titulo_publico',
          }),
        ],
      }),
      { knownAt: KNOWN_AT, newId: counter() },
    );
    const sources = rows.versions[0].fieldSources;
    expect(sources.name.fonte).toBe('gerado_na_carga');
    expect(sources.category.fonte).toBe('sistema_anterior');
    expect(sources.mold.fonte).toBe('derivado_da_categoria');
    expect(sources).not.toHaveProperty('desk');
    expect(sources.issuerCnpj).toBeUndefined();
  });

  it('as propostas de união apontam para os UUIDs novos, com membros e candidatos', () => {
    const rows = toInitialLoadRows(
      plan({
        instruments: [
          instrument({ legacyId: 'mz' }),
          instrument({ legacyId: 's2' }),
          instrument({ legacyId: 'sr' }),
        ],
        unionProposals: [
          {
            targetLegacyId: null,
            legacyIds: ['sr'],
            reason: 'classe_a_confirmar',
            candidates: ['mz', 's2'],
          },
        ],
      }),
      { knownAt: KNOWN_AT, newId: counter() },
    );
    const idOf = new Map(rows.instruments.map((i) => [i.legacyId, i.id]));
    const [proposal] = rows.proposals;
    expect(proposal).toMatchObject({ reason: 'classe_a_confirmar', targetInstrumentId: null });
    expect(rows.members).toEqual([
      { proposalId: proposal.id, instrumentId: idOf.get('sr'), role: 'MEMBER' },
      { proposalId: proposal.id, instrumentId: idOf.get('mz'), role: 'CANDIDATE' },
      { proposalId: proposal.id, instrumentId: idOf.get('s2'), role: 'CANDIDATE' },
    ]);
  });

  it('proposta que aponta para fora da carga é erro, não linha solta', () => {
    expect(() =>
      toInitialLoadRows(
        plan({
          instruments: [instrument({})],
          unionProposals: [
            {
              targetLegacyId: 'fora',
              legacyIds: ['legacy-1'],
              reason: 'mesmo_rotulo',
              candidates: [],
            },
          ],
        }),
        { knownAt: KNOWN_AT, newId: counter() },
      ),
    ).toThrow(/fora da carga/);
  });
});

describe('a exportação passa pelo Zod', () => {
  it('rejeita um arquivo fora do formato', () => {
    expect(() => planFromExport([{ nome: 'sem id' }], [])).toThrow();
    expect(() => planFromExport([], [])).toThrow();
  });
});
