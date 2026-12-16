import { beforeEach, describe, expect, it, vi } from 'vitest';

const servicerRepo = vi.hoisted(() => ({
  lastMappingFor: vi.fn(),
  knownCredits: vi.fn(),
  knownVehicleNames: vi.fn(),
  listServicerBatches: vi.fn(),
  servicerBatchById: vi.fn(),
}));
const cashRepo = vi.hoisted(() => ({
  lastPaymentMappingFor: vi.fn(),
  vehicleNameByCode: vi.fn(),
  openCashFacts: vi.fn(),
  vehicleIdsByName: vi.fn(),
  listPaymentBatches: vi.fn(),
  paymentBatchById: vi.fn(),
}));
const creditRepo = vi.hoisted(() => ({ vehiclesAt: vi.fn() }));

vi.mock('../../repositories/servicerRepository', () => servicerRepo);
vi.mock('../../repositories/cashRepository', () => cashRepo);
vi.mock('../../repositories/creditRepository', () => creditRepo);
vi.mock('@shared/database/managerScope', () => ({
  fundIdsInScope: async (scope: { all: boolean; managerCnpjs: string[] }) =>
    scope.all ? null : new Set(scope.managerCnpjs.includes('AAA') ? ['fa'] : []),
}));

import type { ManagerScope } from '@shared/domain/managerScope';

import { paymentsIngestionService } from '../../services/paymentsIngestionService';
import { servicerIngestionService } from '../../services/servicerIngestionService';

const NOW = new Date('2026-12-16T15:00:00.000Z');
const A: ManagerScope = { userId: 'u1', all: false, managerCnpjs: ['AAA'] };
const NONE: ManagerScope = { userId: 'u3', all: false, managerCnpjs: [] };
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };

const fact = (vehicle: string) => ({
  dataBase: '2026-10-31',
  vehicle,
  debtorName: null,
  balance: 100,
  collateralValue: null,
  overdueAmount: null,
  daysPastDue: null,
  paidInstallments: null,
  totalInstallments: null,
  rate: null,
  indexer: null,
  duration: null,
  maturity: null,
  issuedMonth: null,
  issuedAmount: null,
  purpose: null,
  behavior: null,
  amortization: null,
  details: {},
});
const credit = (code: string, vehicle: string) => ({
  instrumentId: `inst-${code}`,
  name: code,
  identifiers: [{ kind: 'rotulo_fonte', value: code, source: 'servicer' }],
  facts: [fact(vehicle)],
  corrections: [],
  active: true,
});

beforeEach(() => {
  vi.resetAllMocks();
  creditRepo.vehiclesAt.mockResolvedValue(
    new Map([
      ['va', { id: 'va', name: 'Veiculo A', fundId: 'fa', fundName: 'Fundo A' }],
      ['vb', { id: 'vb', name: 'Veiculo B', fundId: 'fb', fundName: 'Fundo B' }],
    ]),
  );
});

describe('arquivo da servicer por gestora', () => {
  const MAPPING = { code: 'codigo', vehicle: 'veiculo', balance: 'saldo' };
  const options = (scope: ManagerScope) => ({ mapping: MAPPING, dataBase: '2026-11-30', scope });
  const file = (...lines: string[]) =>
    Buffer.from(['codigo;veiculo;saldo', ...lines].join('\n'), 'utf8');

  beforeEach(() => {
    servicerRepo.knownVehicleNames.mockResolvedValue(['Veiculo A', 'Veiculo B']);
    servicerRepo.knownCredits.mockResolvedValue([
      credit('CCI-A', 'Veiculo A'),
      credit('CCI-B', 'Veiculo B'),
    ]);
  });

  it('o arquivo que só mexe em CCIs do escopo, sem deixar CCI de fora ausente, passa', async () => {
    servicerRepo.knownCredits.mockResolvedValue([credit('CCI-A', 'Veiculo A')]);
    const analysis = await servicerIngestionService.analyse(
      file('CCI-A;Veiculo A;120,00'),
      'a.csv',
      options(A),
      NOW,
    );
    expect(analysis.plan?.counts.matched).toBe(1);
  });

  it('a CCI de outra gestora que o arquivo deixa de trazer barra o envio (ficaria ausente)', async () => {
    await expect(
      servicerIngestionService.analyse(file('CCI-A;Veiculo A;120,00'), 'a.csv', options(A), NOW),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORA_DA_GESTORA' });
  });

  it('a CCI de outra gestora dentro do arquivo barra a prévia e o envio', async () => {
    const both = file('CCI-A;Veiculo A;120,00', 'CCI-B;Veiculo B;90,00');
    await expect(
      servicerIngestionService.analyse(both, 'ab.csv', options(A), NOW),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORA_DA_GESTORA' });
    await expect(
      servicerIngestionService.receive(both, 'ab.csv', options(A), 'u1', NOW),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORA_DA_GESTORA' });
  });

  it('veículo novo (sem fundo) só passa para quem vê todas', async () => {
    servicerRepo.knownCredits.mockResolvedValue([
      credit('CCI-A', 'Veiculo A'),
      credit('CCI-N', 'Veiculo A'),
    ]);
    const novo = file('CCI-A;Veiculo A;120,00', 'CCI-N;Veiculo Novo;10,00');
    await expect(
      servicerIngestionService.analyse(novo, 'n.csv', options(A), NOW),
    ).rejects.toMatchObject({ code: 'FORA_DA_GESTORA' });
    const all = await servicerIngestionService.analyse(novo, 'n.csv', options(ALL), NOW);
    expect(all.plan?.newVehicles).toEqual(['Veiculo Novo']);
  });

  it('quem vê todas, e quem envia sem escopo (job), não são barrados', async () => {
    const both = file('CCI-A;Veiculo A;120,00', 'CCI-B;Veiculo B;90,00');
    const all = await servicerIngestionService.analyse(both, 'ab.csv', options(ALL), NOW);
    expect(all.plan?.counts.matched).toBe(2);
    const internal = await servicerIngestionService.analyse(
      both,
      'ab.csv',
      { mapping: MAPPING, dataBase: '2026-11-30' },
      NOW,
    );
    expect(internal.plan?.counts.matched).toBe(2);
  });

  it('o reprocesso de lote confere o escopo, e lote inexistente continua 404', async () => {
    servicerRepo.servicerBatchById.mockResolvedValue(null);
    await expect(servicerIngestionService.reprocess('x', 'u1', NOW, A)).rejects.toMatchObject({
      statusCode: 404,
      code: 'LOTE_NAO_ENCONTRADO',
    });
  });

  it('o histórico traz só os lotes que a pessoa enviou, e tudo para quem vê todas', async () => {
    servicerRepo.listServicerBatches.mockResolvedValue([
      { id: '1', importedBy: 'u1' },
      { id: '2', importedBy: 'outra' },
    ]);
    expect((await servicerIngestionService.list(30, A)).map((b) => b.id)).toEqual(['1']);
    expect(await servicerIngestionService.list(30, ALL)).toHaveLength(2);
    expect(await servicerIngestionService.list(30)).toHaveLength(2);
  });
});

describe('arquivo de pagamentos por gestora', () => {
  const MAPPING = { vehicle: 'veiculo', month: 'mes', received: 'recebido' };
  const options = (scope: ManagerScope) => ({
    layout: 'mensal' as const,
    mapping: MAPPING,
    scope,
  });
  const file = (...lines: string[]) =>
    Buffer.from(['veiculo;mes;recebido', ...lines].join('\n'), 'utf8');

  beforeEach(() => {
    cashRepo.openCashFacts.mockResolvedValue([]);
    cashRepo.vehicleIdsByName.mockResolvedValue(
      new Map([
        ['veiculo a', 'va'],
        ['veiculo b', 'vb'],
      ]),
    );
  });

  it('o arquivo só com veículo do escopo passa', async () => {
    const analysis = await paymentsIngestionService.analyse(
      file('Veiculo A;2026-10;1000,00'),
      'p.csv',
      options(A),
      NOW,
    );
    expect(analysis.plan?.changed).toHaveLength(1);
  });

  it('o veículo de outra gestora barra a prévia e o envio', async () => {
    const both = file('Veiculo A;2026-10;1000,00', 'Veiculo B;2026-10;500,00');
    await expect(
      paymentsIngestionService.analyse(both, 'p.csv', options(A), NOW),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORA_DA_GESTORA' });
    await expect(
      paymentsIngestionService.receive(both, 'p.csv', options(A), 'u1', NOW),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORA_DA_GESTORA' });
  });

  it('quem não tem vínculo é barrado até pelo veículo do escopo de outra pessoa', async () => {
    await expect(
      paymentsIngestionService.analyse(
        file('Veiculo A;2026-10;1000,00'),
        'p.csv',
        options(NONE),
        NOW,
      ),
    ).rejects.toMatchObject({ code: 'FORA_DA_GESTORA' });
  });

  it('o veículo que o cadastro não conhece não é gravado e não barra', async () => {
    const analysis = await paymentsIngestionService.analyse(
      file('Veiculo A;2026-10;1000,00', 'Veiculo Fantasma;2026-10;5,00'),
      'p.csv',
      options(A),
      NOW,
    );
    expect(analysis.plan?.unknownVehicles).toEqual(['Veiculo Fantasma']);
  });

  it('quem vê todas passa com os dois veículos', async () => {
    const both = file('Veiculo A;2026-10;1000,00', 'Veiculo B;2026-10;500,00');
    const analysis = await paymentsIngestionService.analyse(both, 'p.csv', options(ALL), NOW);
    expect(analysis.plan?.changed).toHaveLength(2);
  });

  it('o histórico traz só os lotes que a pessoa enviou', async () => {
    cashRepo.listPaymentBatches.mockResolvedValue([
      { id: '1', importedBy: 'u1' },
      { id: '2', importedBy: 'outra' },
    ]);
    expect((await paymentsIngestionService.list(30, A)).map((b) => b.id)).toEqual(['1']);
    expect(await paymentsIngestionService.list(30, ALL)).toHaveLength(2);
  });
});
