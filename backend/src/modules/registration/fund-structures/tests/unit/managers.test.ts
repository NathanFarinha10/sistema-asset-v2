import { describe, expect, it } from 'vitest';

import { resolveFundManagers, type ManagerSighting } from '../../utils/managers';

const ASSET = '45036300000169';
const GESTAO = '08647754000140';

const s = (
  fundCnpj: string,
  date: string,
  managerCnpj: string | null,
  managerName: string | null,
): ManagerSighting => ({ fundCnpj, date, managerCnpj, managerName });

describe('gestora de cada fundo (gestorasDosFundos, §24)', () => {
  it('o CNPJ identifica; o rótulo é o nome mais completo que apareceu', () => {
    const m = resolveFundManagers([
      s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO E INVESTIMENTOS LTDA'),
      s('HGI', '2026-07-03', GESTAO, 'HIGH GESTAO'),
    ]);
    expect(m.get('HGI')).toEqual({
      cnpj: GESTAO,
      label: 'HIGH GESTAO E INVESTIMENTOS LTDA',
      resolvedBy: 'carteira',
    });
  });

  it('vale a carteira mais recente que traz o CNPJ, não a mais antiga', () => {
    const m = resolveFundManagers([
      s('F', '2024-01-01', GESTAO, 'HIGH GESTAO'),
      s('F', '2026-01-01', ASSET, 'HIGH ASSET'),
      s('F', '2026-06-01', null, null),
    ]);
    expect(m.get('F')?.cnpj).toBe(ASSET);
  });

  it('sem CNPJ, o nome que casa com uma gestora só entra nela, marcado (HIGH Multi)', () => {
    const m = resolveFundManagers([
      s('MULTI', '2026-09-23', null, 'High Asset Management'),
      s('HIGH', '2026-09-23', ASSET, 'HIGH ASSET'),
      s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO E INVESTIMENTOS LTDA'),
    ]);
    expect(m.get('MULTI')).toEqual({ cnpj: ASSET, label: 'HIGH ASSET', resolvedBy: 'nome' });
  });

  it('nome que casa com duas gestoras não é palpite', () => {
    const m = resolveFundManagers([
      s('X', '2026-09-23', null, 'HIGH'),
      s('A', '2026-09-23', ASSET, 'HIGH ASSET'),
      s('B', '2026-09-23', GESTAO, 'HIGH GESTAO'),
    ]);
    expect(m.get('X')).toBeNull();
  });

  it("prefixo é por palavra: 'HIGH ASSETS' não é 'HIGH ASSET'", () => {
    const m = resolveFundManagers([
      s('X', '2026-09-23', null, 'HIGH ASSETS'),
      s('A', '2026-09-23', ASSET, 'HIGH ASSET'),
    ]);
    expect(m.get('X')).toBeNull();
  });

  it('a ficha resolve o fundo cujo arquivo não declara gestora (BTowers)', () => {
    const m = resolveFundManagers(
      [
        s('BTOWERS', '2026-09-24', null, null),
        s('DAMA', '2026-09-24', GESTAO, 'HIGH GESTAO E INVESTIMENTOS LTDA'),
      ],
      new Map([['BTOWERS', { managerCnpj: GESTAO, managerName: 'HIGH GESTAO' }]]),
    );
    expect(m.get('BTOWERS')).toEqual({
      cnpj: GESTAO,
      label: 'HIGH GESTAO E INVESTIMENTOS LTDA',
      resolvedBy: 'ficha',
    });
  });

  it('CNPJ da ficha vale sobre o da carteira; nome solto na ficha, não', () => {
    const byCnpj = resolveFundManagers(
      [s('F', '2026-09-24', ASSET, 'HIGH ASSET')],
      new Map([['F', { managerCnpj: GESTAO, managerName: null }]]),
    );
    expect(byCnpj.get('F')?.cnpj).toBe(GESTAO);

    const byName = resolveFundManagers(
      [s('F', '2026-09-24', ASSET, 'HIGH ASSET'), s('G', '2026-09-24', GESTAO, 'HIGH GESTAO')],
      new Map([['F', { managerCnpj: null, managerName: 'HIGH GESTAO' }]]),
    );
    expect(byName.get('F')?.cnpj).toBe(ASSET);
  });

  it('fundo sem gestora em carteira nenhuma fica sem gestora', () => {
    expect(resolveFundManagers([s('BTOWERS', '2026-09-24', null, null)]).get('BTOWERS')).toBeNull();
  });
});
