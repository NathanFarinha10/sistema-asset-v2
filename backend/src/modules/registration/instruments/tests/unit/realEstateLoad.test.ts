import { describe, expect, it } from 'vitest';

import {
  carteiraNameOf,
  foldName,
  normalizeRegistration,
  planRealEstateLoad,
  type LegacyUnit,
  type RegistryProperty,
} from '../../utils/realEstateLoad';

const CARTORIO_1 = 'Cartório  de Registro de Imóveis da 1ª Circunscrição de Itumbiara-GO';
const CARTORIO_2 = 'Cartório de Registro de Imóveis da 2ª Circunscrição de Itumbiara-GO';

const unit = (over: Partial<LegacyUnit> & { codigo: string }): LegacyUnit => ({
  id: over.codigo,
  tipo: 'Apartamento',
  ap: null,
  torre: null,
  empreendimento: null,
  endereco: null,
  cidade: 'Itumbiara',
  uf: 'GO',
  cep: null,
  cartorio: CARTORIO_1,
  areaTotal: null,
  matricula: null,
  matriculaData: null,
  certidaoOnusData: null,
  indisponivel: null,
  indisponibilidadeDesc: null,
  garagens: null,
  escaninhos: null,
  ...over,
});

const property = (id: string, name: string, identifiers: RegistryProperty['identifiers'] = []) => ({
  id,
  name,
  identifiers,
});

describe('nome e matrícula da unidade', () => {
  it('o nome da carteira é empreendimento, torre e unidade; Belvedere não tem torre', () => {
    expect(carteiraNameOf({ empreendimento: 'Bella', torre: 'Aurora', ap: '101' })).toBe(
      'Bella Aurora 101',
    );
    expect(carteiraNameOf({ empreendimento: 'Belvedere', torre: null, ap: '301' })).toBe(
      'Belvedere 301',
    );
  });

  it('a comparação do nome ignora acento, caixa e espaço sobrando', () => {
    expect(foldName('  Bella   AURORA 101 ')).toBe('bella aurora 101');
    expect(foldName('Imóvel - Brookfield')).toBe('imovel - brookfield');
  });

  it('a matrícula com e sem ponto é a mesma; vazia ou sem dígito não é matrícula', () => {
    expect(normalizeRegistration('28.778')).toBe('28778');
    expect(normalizeRegistration('28778')).toBe('28778');
    expect(normalizeRegistration('029.520')).toBe('29520');
    expect(normalizeRegistration('')).toBeNull();
    expect(normalizeRegistration(null)).toBeNull();
    // O nome do bloco da carteira não é matrícula.
    expect(normalizeRegistration('BELLA AURORA 101')).toBeNull();
  });
});

describe('casamento da unidade com o imóvel do cadastro', () => {
  const properties = [
    property('p-ba101', 'Bella Aurora 101', [{ kind: 'matricula', value: 'BELLA AURORA 101' }]),
    property('p-ba404', 'Bella Aurora 404'),
    property('p-be301', 'Belvedere 301'),
    property('p-ba1403', 'Bella Aurora 1403'),
    property('p-torre', 'Imóvel - Brookfield Towers'),
  ];
  const units = [
    unit({
      codigo: 'BA-101',
      empreendimento: 'Bella',
      torre: 'Aurora',
      ap: '101',
      matricula: '29.520',
    }),
    // O código da 404 é "404-BA", invertido: o casamento não usa o código.
    unit({
      codigo: '404-BA',
      empreendimento: 'Bella',
      torre: 'Aurora',
      ap: '404',
      matricula: '29539',
    }),
    unit({
      codigo: 'BE-301',
      empreendimento: 'Belvedere',
      ap: '301',
      cartorio: CARTORIO_2,
      matricula: '31.100',
    }),
  ];
  const plan = planRealEstateLoad(units, properties);

  it('casa pelo nome da carteira, e não pelo código (404-BA casa com Bella Aurora 404)', () => {
    expect(plan.units.map((u) => [u.unit.codigo, u.match, u.instrumentId])).toEqual([
      ['BA-101', 'casada', 'p-ba101'],
      ['404-BA', 'casada', 'p-ba404'],
      ['BE-301', 'casada', 'p-be301'],
    ]);
    expect(plan.counts).toMatchObject({ casada: 3, sem_cadastro: 0, ambigua: 0 });
  });

  it('a matrícula entra como identificador, normalizada; o nome do bloco que estava no lugar dela fica', () => {
    const [ba101] = plan.units;
    expect(ba101.identifier).toEqual({ kind: 'matricula', value: '29520' });
    expect(plan.units[2].identifier).toEqual({ kind: 'matricula', value: '31100' });
  });

  it('não repete a matrícula que o imóvel já tem', () => {
    const again = planRealEstateLoad(
      [units[0]],
      [property('p-ba101', 'Bella Aurora 101', [{ kind: 'matricula', value: '29.520' }])],
    );
    expect(again.units[0].identifier).toBeNull();
  });

  it('o imóvel do cadastro que nenhuma unidade reivindica sai à parte (Bella Aurora 1403, Brookfield)', () => {
    expect(plan.propertiesWithoutUnit.map((p) => p.name).sort()).toEqual([
      'Bella Aurora 1403',
      'Imóvel - Brookfield Towers',
    ]);
  });

  it('unidade sem cadastro vira pendência, nunca imóvel criado em silêncio', () => {
    const missing = planRealEstateLoad(
      [
        unit({
          codigo: 'BA-999',
          empreendimento: 'Bella',
          torre: 'Aurora',
          ap: '999',
          matricula: '1',
        }),
      ],
      properties,
    );
    expect(missing.units[0]).toMatchObject({
      match: 'sem_cadastro',
      instrumentId: null,
      identifier: null,
    });
    expect(missing.units[0].pendencies[0]).toContain('não está no cadastro');
  });

  it('dois imóveis com o mesmo nome são ambíguos: nada se grava', () => {
    const ambiguous = planRealEstateLoad(
      [
        unit({
          codigo: 'BA-101',
          empreendimento: 'Bella',
          torre: 'Aurora',
          ap: '101',
          matricula: '29520',
        }),
      ],
      [property('a', 'Bella Aurora 101'), property('b', 'BELLA AURORA 101')],
    );
    expect(ambiguous.units[0]).toMatchObject({
      match: 'ambigua',
      instrumentId: null,
      identifier: null,
    });
  });
});

describe('matrícula: o que pede olhar', () => {
  const props = [property('a', 'Bella Aurora 101'), property('b', 'Bella Aurora 102')];

  it('sem matrícula é pendência, e a ficha segue', () => {
    const plan = planRealEstateLoad(
      [unit({ codigo: 'BA-101', empreendimento: 'Bella', torre: 'Aurora', ap: '101' })],
      props,
    );
    expect(plan.units[0].identifier).toBeNull();
    expect(plan.units[0].pendencies).toContain('Sem matrícula.');
    expect(plan.counts.semMatricula).toBe(1);
    expect(plan.units[0].profile.unidade).toBe('101');
  });

  it('a mesma matrícula em duas unidades do mesmo cartório não identifica nenhuma', () => {
    const plan = planRealEstateLoad(
      [
        unit({
          codigo: 'BA-101',
          empreendimento: 'Bella',
          torre: 'Aurora',
          ap: '101',
          matricula: '29.520',
        }),
        unit({
          codigo: 'BA-102',
          empreendimento: 'Bella',
          torre: 'Aurora',
          ap: '102',
          matricula: '29520',
        }),
      ],
      props,
    );
    expect(plan.units.map((u) => u.identifier)).toEqual([null, null]);
    expect(plan.counts.matriculaRepetida).toBe(2);
  });

  it('a mesma matrícula em cartórios diferentes é de imóveis diferentes', () => {
    const plan = planRealEstateLoad(
      [
        unit({
          codigo: 'BA-101',
          empreendimento: 'Bella',
          torre: 'Aurora',
          ap: '101',
          matricula: '500',
        }),
        unit({
          codigo: 'BA-102',
          empreendimento: 'Bella',
          torre: 'Aurora',
          ap: '102',
          matricula: '500',
          cartorio: CARTORIO_2,
        }),
      ],
      props,
    );
    expect(plan.units.map((u) => u.identifier?.value)).toEqual(['500', '500']);
  });
});

describe('a ficha que entra', () => {
  const plan = planRealEstateLoad(
    [
      unit({
        codigo: 'BA-404',
        empreendimento: 'Bella',
        torre: 'Aurora',
        ap: '404',
        endereco: 'Avenida JK, s/n, Qd. 38, Lote S/L, Jardim América',
        cep: '75523-425',
        matricula: '29539',
        matriculaData: '2026-03-02',
        certidaoOnusData: '2026-05-26',
        garagens: ['52/52A'],
        escaninhos: ['50'],
        areaTotal: null,
        // Campos digitados que não entram: valores, status, venda.
      }),
    ],
    [property('p', 'Bella Aurora 404')],
  );
  const [only] = plan.units;

  it('leva identificação, local, registro, vagas e escaninhos; o cartório sem espaço dobrado', () => {
    expect(only.profile).toMatchObject({
      empreendimento: 'Bella',
      torre: 'Aurora',
      unidade: '404',
      tipo_unidade: 'Apartamento',
      cidade: 'Itumbiara',
      uf: 'GO',
      cep: '75523-425',
      matricula_data: '2026-03-02',
      certidao_onus_data: '2026-05-26',
      garagens: '52/52A',
      escaninhos: '50',
    });
    expect(only.profile.cartorio).toBe(
      'Cartório de Registro de Imóveis da 1ª Circunscrição de Itumbiara-GO',
    );
  });

  it('o que está vazio não entra, e área zero ou nula não vira campo', () => {
    expect(only.profile).not.toHaveProperty('area_total');
    expect(only.profile).not.toHaveProperty('indisponivel');
    expect(only.profile).not.toHaveProperty('indisponibilidade_descricao');
  });

  it('valores, status, propostas e fluxos não fazem parte da ficha (armadilhas 2 a 5 do pacote)', () => {
    const keys = Object.keys(only.profile).join(' ');
    for (const banned of [
      'status',
      'valor',
      'proposta',
      'pagamento',
      'fluxo',
      'comissao',
      'custo',
    ]) {
      expect(keys).not.toContain(banned);
    }
  });
});
