import { describe, expect, it } from 'vitest';

import {
  parseQuadro,
  planEquityStructure,
  type LegacyProjectInfo,
  type LegacyStructureRow,
  type RegistryInstrument,
} from '../../utils/equityStructureLoad';

// Linhas reais de `estrutura.csv` do pacote real-estate-equity.
const SANTUA: LegacyStructureRow = {
  empreendimento: 'Santuá',
  codigo: '6.3',
  socia: 'Palme',
  spe: 'RP013 Cons. Inc. Ltda',
  quadro: 'Palme 2.0% · PALME BOOK 01 98.0%',
  hdiLookThroughPct: 87.04,
};
const DUO: LegacyStructureRow = {
  empreendimento: 'Duo',
  codigo: '10.1.2',
  socia: 'TGH',
  spe: 'Spe Parque Amazônia Inc. Ltda',
  quadro: 'SOMOS 10.0% · PARTINI 10.0% · PORTO BELO 10.0% · NOVA 20.0% · TGH 50.0%',
  hdiLookThroughPct: 0.04,
};
const LIFE: LegacyStructureRow = {
  empreendimento: 'Life',
  codigo: '10.1.9',
  socia: 'TGH',
  spe: 'Spe Estrela Emp. Imob. Ltda',
  quadro: 'IN INTELIG CONSTRUTIVA 0.3% · TGH 99.8%',
  hdiLookThroughPct: 0.0798,
};
const ALTO: LegacyStructureRow = {
  empreendimento: 'Alto da Gloria',
  codigo: '8',
  socia: 'Bird',
  spe: 'Bird SPE 01',
  quadro: 'HDI 100.0%',
  hdiLookThroughPct: 100,
};
const JD_AMERICA: LegacyStructureRow = {
  empreendimento: 'Jd América 3',
  codigo: '0.2',
  socia: 'HDI',
  spe: 'Real Estate SPE 01',
  quadro: 'HDI 100.0%',
  hdiLookThroughPct: 100,
};
const BALDANI: LegacyStructureRow = {
  empreendimento: 'Baldani',
  codigo: '9.2',
  socia: 'Somos',
  spe: 'SPE Baldani',
  quadro: 'SOMOS 50.0%',
  hdiLookThroughPct: 50,
};

const projects: LegacyProjectInfo[] = [
  { name: 'Santuá', cidade: 'Goiânia', uf: 'GO' },
  { name: 'Duo', cidade: null, uf: null },
];
const hdi: RegistryInstrument = {
  id: 'hdi-id',
  name: 'HIGH DES IMO',
  category: 'participacao',
  identifiers: [],
};
const rows = [SANTUA, DUO, LIFE, ALTO, JD_AMERICA, BALDANI];

describe('parseQuadro', () => {
  it('lê os sócios e os percentuais da fonte', () => {
    expect(parseQuadro('Palme 2.0% · PALME BOOK 01 98.0%')).toEqual([
      { name: 'Palme', pct: 2 },
      { name: 'PALME BOOK 01', pct: 98 },
    ]);
  });

  it('lê nome com ponto, e comercial e percentual com casas', () => {
    expect(parseQuadro('M. PIMENTEL ENGENHARIA 20.0% · TGARP&A 85.0% · TGH 0.0798%')).toEqual([
      { name: 'M. PIMENTEL ENGENHARIA', pct: 20 },
      { name: 'TGARP&A', pct: 85 },
      { name: 'TGH', pct: 0.0798 },
    ]);
  });

  it('devolve nulo quando o texto não tem a forma esperada', () => {
    expect(parseQuadro('Palme sem percentual')).toBeNull();
  });
});

describe('planEquityStructure', () => {
  const plan = planEquityStructure(rows, projects, [hdi]);
  const node = (key: string) => plan.nodes.find((n) => n.key === key);

  it('acha a HDI (HIGH DES IMO) no cadastro e cria uma holding para cada sócia', () => {
    expect(plan.hdi).toEqual({ instrumentId: 'hdi-id', name: 'HIGH DES IMO' });
    // Bird, Palme, Somos e TGH; a "HDI" como sócia não é holding à parte.
    expect(plan.nodes.filter((n) => n.role === 'holding').map((n) => n.name)).toEqual([
      'Bird',
      'Palme',
      'Somos',
      'TGH',
    ]);
    expect(plan.counts).toMatchObject({ empreendimentos: 6, holdings: 4, criar: 10 });
  });

  it('a fatia da HDI na holding fica sem percentual: não existe nos dados', () => {
    const palme = node('holding:palme');
    expect(palme?.holders).toEqual([{ ref: { kind: 'hdi' }, pct: null }]);
    expect(palme?.note).toContain('não consta nos dados do sistema anterior');
  });

  it('o empreendimento ganha a ficha cadastral e o look-through informado, sem valores', () => {
    const santua = node('empreendimento:6.3');
    expect(santua?.profile).toEqual({
      natureza: 'empreendimento',
      spe_nome: 'RP013 Cons. Inc. Ltda',
      cidade: 'Goiânia',
      uf: 'GO',
      participacao_efetiva_informada: 87.04,
    });
    expect(santua?.code).toBe('6.3');
    // VGV, custo, unidades e status não entram: são do motor e da ingestão da planilha.
    expect(Object.keys(santua?.profile ?? {})).not.toContain('vgv');
  });

  it('o quadro direto aponta para a holding quando o nome casa, e para o nome quando não', () => {
    expect(node('empreendimento:6.3')?.holders).toEqual([
      { ref: { kind: 'node', key: 'holding:palme' }, pct: 2 },
      { ref: { kind: 'name', name: 'PALME BOOK 01' }, pct: 98 },
    ]);
    expect(node('empreendimento:10.1.2')?.holders).toHaveLength(5);
    expect(node('empreendimento:10.1.2')?.holders?.[0]).toEqual({
      ref: { kind: 'node', key: 'holding:somos' },
      pct: 10,
    });
  });

  it('"HDI 100%" no quadro aponta para a própria HDI', () => {
    expect(node('empreendimento:0.2')?.holders).toEqual([{ ref: { kind: 'hdi' }, pct: 100 }]);
    expect(node('empreendimento:8')?.holders).toEqual([{ ref: { kind: 'hdi' }, pct: 100 }]);
  });

  it('o quadro que a fonte soma errado vira pendência e não entra (Life: 100,1%)', () => {
    const life = node('empreendimento:10.1.9');
    expect(life?.holders).toBeNull();
    expect(life?.pendencies[0]).toContain('100.1%');
    expect(plan.counts.quadrosComPendencia).toBe(1);
  });

  it('quadro abaixo de 100% entra como veio (Baldani: SOMOS 50%)', () => {
    expect(node('empreendimento:9.2')?.holders).toEqual([
      { ref: { kind: 'node', key: 'holding:somos' }, pct: 50 },
    ]);
  });

  it('é idempotente: o que já tem o código da planilha ou o nome da holding é reaproveitado', () => {
    const existing: RegistryInstrument[] = [
      hdi,
      {
        id: 'santua-id',
        name: 'Santuá',
        category: 'participacao',
        identifiers: [{ kind: 'rotulo_fonte', value: '6.3', source: 'sistema_anterior' }],
      },
      { id: 'palme-id', name: 'PALME', category: 'participacao', identifiers: [] },
    ];
    const again = planEquityStructure(rows, projects, existing);
    expect(again.nodes.find((n) => n.key === 'empreendimento:6.3')?.instrumentId).toBe('santua-id');
    expect(again.nodes.find((n) => n.key === 'holding:palme')?.instrumentId).toBe('palme-id');
    expect(again.counts.jaExistem).toBe(2);
  });

  it('o código da planilha de outra fonte não reaproveita o cadastro', () => {
    const other: RegistryInstrument = {
      id: 'x',
      name: 'Outro',
      category: 'participacao',
      identifiers: [{ kind: 'rotulo_fonte', value: '6.3', source: 'memoria_de_calculo' }],
    };
    const again = planEquityStructure([SANTUA], projects, [hdi, other]);
    expect(again.nodes.find((n) => n.key === 'empreendimento:6.3')?.instrumentId).toBeNull();
  });

  it('reconhece a HDI pelo nome que a carteira dá (HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA)', () => {
    const real: RegistryInstrument = {
      id: 'hdi-real',
      name: 'HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA',
      category: 'participacao',
      identifiers: [],
    };
    expect(planEquityStructure([ALTO], projects, [real]).hdi?.instrumentId).toBe('hdi-real');
  });

  it('avisa quando o sócio só com nome parece um cadastro existente, sem vincular sozinho', () => {
    const book: RegistryInstrument = {
      id: 'book-id',
      name: 'PALME BOOK 1 DESENVOLVIMENTO LTDA',
      category: 'participacao',
      identifiers: [],
    };
    const result = planEquityStructure([SANTUA], projects, [hdi, book]);
    expect(result.pendencies.some((p) => p.includes('PALME BOOK 1 DESENVOLVIMENTO LTDA'))).toBe(
      true,
    );
    // O vínculo continua só com o nome: o nome não identifica.
    expect(result.nodes.find((n) => n.key === 'empreendimento:6.3')?.holders?.[1].ref).toEqual({
      kind: 'name',
      name: 'PALME BOOK 01',
    });
  });

  it('sem a HDI no cadastro, não planeja o vínculo das holdings e avisa', () => {
    const semHdi = planEquityStructure([SANTUA], projects, []);
    expect(semHdi.hdi).toBeNull();
    expect(semHdi.pendencies[0]).toContain('HIGH DES IMO');
    expect(semHdi.nodes.find((n) => n.key === 'holding:palme')?.holders).toBeNull();
  });
});
