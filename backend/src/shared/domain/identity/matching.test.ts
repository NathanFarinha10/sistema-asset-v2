import { describe, expect, it } from 'vitest';

import { deriveIdentity, ownerKey, type SourceLine } from './derive';
import { matchLine, type CorrespondenceIndex } from './matching';

const HOUSE = new Set(['BR0E33CTF018', 'BR0E33CTF067']);

const line = (overrides: Partial<SourceLine>): SourceLine => ({
  source: 'xml_anbima',
  assetClass: 'titprivado',
  description: 'x',
  isin: null,
  code: null,
  ...overrides,
});

/** Monta o índice a partir de instrumentos com seus identificadores derivados. */
const indexOf = (instruments: Record<string, SourceLine[]>): CorrespondenceIndex => {
  const owners = new Map<string, string>();
  const isinsOf = new Map<string, Set<string>>();
  for (const [id, lines] of Object.entries(instruments)) {
    for (const item of lines) {
      for (const identifier of deriveIdentity(item, HOUSE).identifiers) {
        owners.set(ownerKey(identifier), id);
        if (identifier.kind === 'isin')
          isinsOf.set(id, (isinsOf.get(id) ?? new Set()).add(identifier.value));
      }
    }
  }
  return { owners, isinsOf };
};

describe('o que cada linha carrega', () => {
  it('título privado: ISIN real e código CETIP', () => {
    const { identifiers } = deriveIdentity(
      line({ isin: 'BRIMWLCRICW3', code: '22G0893940' }),
      HOUSE,
    );
    expect(identifiers.map((i) => `${i.kind}:${i.value}`)).toEqual([
      'isin:BRIMWLCRICW3',
      'cetip:22G0893940',
    ]);
  });

  it('título público: só o ISIN da STN, nunca o código do tipo', () => {
    const { identifiers } = deriveIdentity(
      line({ assetClass: 'titpublico', isin: 'BRSTNCLF1RG5', code: '210100' }),
      HOUSE,
    );
    expect(identifiers.map((i) => i.kind)).toEqual(['isin']);
  });

  it('título público da memória sem ISIN: tipo SELIC e vencimento do nome', () => {
    const { identifiers } = deriveIdentity(
      line({
        source: 'memoria_de_calculo',
        assetClass: 'titpublico',
        description: 'LFT REF 01/09/2026',
      }),
      HOUSE,
    );
    expect(identifiers).toEqual([
      { kind: 'selic_vencimento', value: '210100|2026-09-01', source: null },
    ]);
  });

  it('caixa não carrega identificador nenhum', () => {
    expect(
      deriveIdentity(line({ assetClass: 'caixa', isin: 'BRBPAC' }), HOUSE).identifiers,
    ).toEqual([]);
  });

  it('o ISIN de classe da casa no CRI é descartado e registrado', () => {
    const result = deriveIdentity(line({ isin: 'BR0E33CTF018', code: '09H00003977-' }), HOUSE);
    expect(result.discardedIsin).toBe('BR0E33CTF018');
    expect(result.identifiers).toEqual([{ kind: 'cetip', value: '09H00003977', source: null }]);
  });

  it('o rótulo da memória vale só para a memória', () => {
    const { identifiers } = deriveIdentity(
      line({
        source: 'memoria_de_calculo',
        assetClass: 'cotas',
        description: 'HIGH FII SR II',
        isin: 'BR0000000000',
      }),
      HOUSE,
    );
    expect(identifiers).toEqual([
      { kind: 'rotulo_fonte', value: 'HIGH FII SR II', source: 'memoria_de_calculo' },
    ]);
  });
});

describe('casamento com o cadastro (regras 4 a 8)', () => {
  it('o rótulo casa sem acento nem caixa, mas só na mesma fonte', () => {
    const memoria = (description: string, source: SourceLine['source'] = 'memoria_de_calculo') =>
      line({ source, assetClass: 'cotas', description, isin: null });
    const index = indexOf({ w: [memoria('Warren Cash Clash')] });
    expect(matchLine(memoria('WARREN  CASH CLASH'), index, HOUSE).status).toBe('matched');
    expect(matchLine(memoria('Warren Cash Clash', 'xml_anbima'), index, HOUSE).status).toBe(
      'unmatched',
    );
  });

  it('a versão só com código encontra o papel que tem código e ISIN', () => {
    const index = indexOf({ a1: [line({ isin: 'BRIMWLCRICW3', code: '22G0893940' })] });
    const result = matchLine(
      line({ source: 'memoria_de_calculo', code: '22G0893940' }),
      index,
      HOUSE,
    );
    expect(result).toMatchObject({ status: 'matched', instrumentId: 'a1', additions: [] });
  });

  it('o ISIN novo de um papel conhecido pelo código é acrescentado', () => {
    const index = indexOf({ a1: [line({ code: '22J1206765' })] });
    const result = matchLine(line({ isin: 'BRASTECRI1O6', code: '22J1206765' }), index, HOUSE);
    expect(result.status).toBe('matched');
    if (result.status === 'matched') {
      expect(result.additions.map((i) => `${i.kind}:${i.value}`)).toEqual(['isin:BRASTECRI1O6']);
    }
  });

  it('dois lotes de mesmo ticker e ISINs diferentes não casam', () => {
    const index = indexOf({
      lote1: [line({ assetClass: 'acoes', isin: 'BRIFCMD07OR0', code: 'IFCM1' })],
    });
    const result = matchLine(
      line({ assetClass: 'acoes', isin: 'BRIFCMD08OR8', code: 'IFCM1' }),
      index,
      HOUSE,
    );
    expect(result.status).toBe('unmatched');
  });

  it('identificadores de dois donos viram conflito, sem mover nada', () => {
    const index = indexOf({
      a1: [line({ isin: 'BRXYZACRI001' })],
      a2: [line({ code: '21I0183215' })],
    });
    const result = matchLine(line({ isin: 'BRXYZACRI001', code: '21I0183215' }), index, HOUSE);
    expect(result).toMatchObject({ status: 'conflict' });
    if (result.status === 'conflict') expect(result.instrumentIds.sort()).toEqual(['a1', 'a2']);
  });

  it('dois títulos públicos de mesmo tipo são papéis diferentes', () => {
    const index = indexOf({
      lft1: [line({ assetClass: 'titpublico', isin: 'BRSTNCLF1RG5', code: '210100' })],
    });
    const result = matchLine(
      line({ assetClass: 'titpublico', isin: 'BRSTNCLF1RH3', code: '210100' }),
      index,
      HOUSE,
    );
    expect(result.status).toBe('unmatched');
  });

  it('linha sem par vira pendência, não instrumento', () => {
    const result = matchLine(line({ code: '99Z9999999' }), indexOf({}), HOUSE);
    expect(result.status).toBe('unmatched');
  });

  it('caixa nunca casa', () => {
    const index = indexOf({ a1: [line({ isin: 'BRXYZACRI001' })] });
    expect(matchLine(line({ assetClass: 'caixa', isin: 'BRBPAC' }), index, HOUSE).status).toBe(
      'unmatched',
    );
  });
});

describe('cota com ISIN de preenchimento (DAMA, 03/11/2026)', () => {
  const RECD = 'inst-recd11';
  const MEZ = 'inst-mez';
  const SRV = 'inst-srv';
  const index = (quotasByCnpj: Record<string, string[]>): CorrespondenceIndex => ({
    owners: new Map(),
    isinsOf: new Map(),
    quotasByCnpj: new Map(Object.entries(quotasByCnpj)),
  });
  const placeholder = (cnpj: string | null) =>
    line({
      assetClass: 'cotas',
      description: 'BR0000000000',
      isin: 'BR0000000000',
      issuerCnpj: cnpj,
    });

  it('o CNPJ do fundo investido identifica a cota quando o cadastro tem uma só (RECD11)', () => {
    const result = matchLine(
      placeholder('53260548000137'),
      index({ '53260548000137': [RECD] }),
      HOUSE,
    );
    expect(result).toMatchObject({ status: 'matched', instrumentId: RECD, additions: [] });
  });

  it('com várias classes no mesmo CNPJ, a linha continua sem par (escolher seria adivinhar)', () => {
    const result = matchLine(
      placeholder('41778415000178'),
      index({ '41778415000178': [MEZ, SRV] }),
      HOUSE,
    );
    expect(result.status).toBe('unmatched');
  });

  it('o ISIN de preenchimento continua sem identificar: só o CNPJ resolve', () => {
    expect(matchLine(placeholder(null), index({ '53260548000137': [RECD] }), HOUSE).status).toBe(
      'unmatched',
    );
    expect(
      matchLine(placeholder('11111111000111'), index({ '53260548000137': [RECD] }), HOUSE).status,
    ).toBe('unmatched');
  });

  it('o CNPJ só vale para cota: um título privado sem identificador não casa por ele', () => {
    const result = matchLine(
      line({ assetClass: 'titprivado', description: 'CRI X', issuerCnpj: '53260548000137' }),
      index({ '53260548000137': [RECD] }),
      HOUSE,
    );
    expect(result.status).toBe('unmatched');
  });

  it('cota com ISIN real casa pelo ISIN, não pelo CNPJ', () => {
    const idx: CorrespondenceIndex = {
      owners: new Map([['isin|BRRECDCTF004', RECD]]),
      isinsOf: new Map([[RECD, new Set(['BRRECDCTF004'])]]),
      quotasByCnpj: new Map([['53260548000137', [SRV]]]),
    };
    const result = matchLine(
      line({ assetClass: 'cotas', isin: 'BRRECDCTF004', issuerCnpj: '53260548000137' }),
      idx,
      HOUSE,
    );
    expect(result).toMatchObject({ status: 'matched', instrumentId: RECD });
  });
});
