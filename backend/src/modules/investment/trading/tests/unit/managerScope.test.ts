import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ManagerScope } from '@shared/domain/managerScope';

import { boletaBoardService } from '../../services/boletaBoardService';
import { committeeService } from '../../services/committeeService';
import { opinionService } from '../../services/opinionService';
import { simulatorService } from '../../services/simulatorService';
import { tradingService } from '../../services/tradingService';

/** Fundos do teste e a gestora (CNPJ) de cada um; `fx` não tem gestora conhecida. */
const FUNDS = vi.hoisted(() => {
  const funds: Record<string, string | null> = {
    fa: '11111111000111',
    fb: '22222222000122',
    fx: null,
  };
  return funds;
});

const trading = vi.hoisted(() => ({
  classOptions: vi.fn(),
  classInfo: vi.fn(),
  listOperations: vi.fn(),
  findOperation: vi.fn(),
  createOperation: vi.fn(),
  recordEvent: vi.fn(),
  latestBasePosition: vi.fn(),
  instrumentInfo: vi.fn(),
  fundNames: vi.fn(),
  userNames: vi.fn(),
  openTasksOf: vi.fn(),
  listBoletas: vi.fn(),
}));
const committees = vi.hoisted(() => ({
  listMinutes: vi.fn(),
  findMinute: vi.fn(),
  updateDraft: vi.fn(),
  closeMinute: vi.fn(),
  createCorrection: vi.fn(),
}));
const opinions = vi.hoisted(() => ({
  listOpinions: vi.fn(),
  findOpinion: vi.fn(),
  signOpinion: vi.fn(),
}));
const sim = vi.hoisted(() => ({
  listScenarios: vi.fn(),
  findScenario: vi.fn(),
  createScenario: vi.fn(),
  archiveScenario: vi.fn(),
}));

vi.mock('@shared/database/managerScope', async () => {
  const { AppError } = await import('@shared/errors');
  const inScope = (scope: ManagerScope, fundId: string) => {
    const manager = FUNDS[fundId];
    return scope.all || (manager !== null && scope.managerCnpjs.includes(manager));
  };
  return {
    fundIdsInScope: async (scope: ManagerScope) =>
      scope.all ? null : new Set(Object.keys(FUNDS).filter((id) => inScope(scope, id))),
    assertFundsInScope: async (scope: ManagerScope, ids: readonly string[]) => {
      if (ids.some((id) => id in FUNDS && !inScope(scope, id))) {
        throw new AppError('Fundo de outra gestora.', 403, { code: 'FORA_DA_GESTORA' });
      }
    },
  };
});
vi.mock('../../repositories/tradingRepository', () => trading);
vi.mock('../../repositories/committeeRepository', () => committees);
vi.mock('../../repositories/opinionRepository', () => opinions);
vi.mock('../../repositories/simulatorRepository', () => sim);

const scopeOf = (...managerCnpjs: string[]): ManagerScope => ({
  userId: 'u',
  all: false,
  managerCnpjs,
});
const ALL: ManagerScope = { userId: 'adm', all: true, managerCnpjs: [] };
const A = scopeOf('11111111000111');
const NOW = new Date('2026-12-16T15:00:00.000Z');
const OUT = { code: 'FORA_DA_GESTORA', statusCode: 403 };
const refused = (promise: Promise<unknown>) => expect(promise).rejects.toMatchObject(OUT);

beforeEach(() => {
  vi.resetAllMocks();
  trading.fundNames.mockResolvedValue(new Map());
  trading.userNames.mockResolvedValue(new Map());
  trading.openTasksOf.mockResolvedValue([]);
});

describe('esteira de operações por gestora', () => {
  const option = (fundId: string) => ({ classId: `c-${fundId}`, fundId, className: 'Sênior' });

  it('lista só as subclasses dos fundos da gestora; "todas" não filtra', async () => {
    trading.classOptions.mockResolvedValue([option('fa'), option('fb')]);

    const mine = await tradingService.classes(A);
    const all = await tradingService.classes(ALL);
    const internal = await tradingService.classes();

    expect(mine.map((r) => r.fundId)).toEqual(['fa']);
    expect(all.map((r) => r.fundId)).toEqual(['fa', 'fb']);
    expect(internal).toHaveLength(2);
  });

  it('lista só as operações dos fundos da gestora', async () => {
    trading.listOperations.mockResolvedValue([]);

    await tradingService.list({}, A);
    expect(trading.listOperations).toHaveBeenLastCalledWith({ fundIds: ['fa'] });

    await tradingService.list({}, ALL);
    expect(trading.listOperations).toHaveBeenLastCalledWith({ fundIds: undefined });
  });

  it('recusa filtrar a lista por um fundo de outra gestora', async () => {
    await refused(tradingService.list({ fundId: 'fb' }, A));
    expect(trading.listOperations).not.toHaveBeenCalled();

    trading.listOperations.mockResolvedValue([]);
    await tradingService.list({ fundId: 'fa' }, A);
    expect(trading.listOperations).toHaveBeenLastCalledWith({ fundId: 'fa', fundIds: undefined });
  });

  it('recusa a prévia e a solicitação numa subclasse de outra gestora', async () => {
    trading.classInfo.mockResolvedValue({ classId: 'c-fb', fundId: 'fb', fundName: 'Fundo B' });

    await refused(tradingService.preview('c-fb', null, NOW, A));
    const input = { classId: 'c-fb', instrumentId: null, requestCommittee: false } as never;
    await refused(tradingService.create(input, 'u', NOW, A));
    expect(trading.createOperation).not.toHaveBeenCalled();
  });

  it('recusa ler e cancelar a operação de um fundo de outra gestora', async () => {
    trading.findOperation.mockResolvedValue({
      id: 'o1',
      fundId: 'fb',
      status: 'em_andamento',
      events: [],
    });

    await refused(tradingService.detail('o1', A));
    await refused(tradingService.cancel('o1', 'Motivo claro', 'u', NOW, A));
    expect(trading.recordEvent).not.toHaveBeenCalled();
  });

  it('cancela a operação do próprio fundo e a "todas" cancela qualquer uma', async () => {
    trading.recordEvent.mockResolvedValue({ eventId: 'e1' });
    trading.findOperation.mockResolvedValue({
      id: 'o1',
      fundId: 'fa',
      status: 'em_andamento',
      events: [],
    });
    const mine = await tradingService.cancel('o1', 'Motivo claro', 'u', NOW, A);
    expect(mine).toEqual({ eventId: 'e1' });

    trading.findOperation.mockResolvedValue({
      id: 'o2',
      fundId: 'fb',
      status: 'em_andamento',
      events: [],
    });
    const other = await tradingService.cancel('o2', 'Motivo claro', 'adm', NOW, ALL);
    expect(other).toEqual({ eventId: 'e1' });
  });

  it('a operação inexistente segue com o 404 da rota', async () => {
    trading.findOperation.mockResolvedValue(null);

    await expect(tradingService.detail('nada', A)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('quadro de boletas por gestora', () => {
  it('filtra os fundos da gestora e recusa o fundo de fora', async () => {
    trading.listBoletas.mockResolvedValue({ rows: [], truncated: false });

    await boletaBoardService.board({}, NOW, A);
    expect(trading.listBoletas).toHaveBeenLastCalledWith(
      expect.objectContaining({ fundIds: ['fa'] }),
    );

    await boletaBoardService.board({}, NOW, ALL);
    expect(trading.listBoletas).toHaveBeenLastCalledWith(
      expect.objectContaining({ fundIds: undefined }),
    );

    await refused(boletaBoardService.board({ fundId: 'fb' }, NOW, A));
  });
});

describe('pareceres do gestor por gestora', () => {
  it('lista só os pareceres dos fundos da gestora', async () => {
    opinions.listOpinions.mockResolvedValue([]);

    await opinionService.list({}, A);
    expect(opinions.listOpinions).toHaveBeenLastCalledWith(
      expect.objectContaining({ fundIds: ['fa'] }),
    );

    await opinionService.list({}, ALL);
    expect(opinions.listOpinions).toHaveBeenLastCalledWith(
      expect.objectContaining({ fundIds: undefined }),
    );
  });

  it('recusa ler e assinar o parecer de outra gestora', async () => {
    opinions.findOpinion.mockResolvedValue({ id: 'p1', fundId: 'fb', status: 'solicitado' });

    await refused(opinionService.detail('p1', A));
    await refused(opinionService.sign('p1', 'u', NOW, A));
    expect(opinions.signOpinion).not.toHaveBeenCalled();
  });

  it('recusa pedir parecer num fundo de outra gestora', async () => {
    const body = { fundo_id: 'fb', boleta_id: null, operacao_id: null } as never;

    await refused(opinionService.create(body, 'u', NOW, A));
  });
});

describe('atas do comitê por gestora', () => {
  it('lista só as atas dos fundos da gestora e recusa o fundo de fora', async () => {
    committees.listMinutes.mockResolvedValue([]);

    await committeeService.list({}, A);
    expect(committees.listMinutes).toHaveBeenLastCalledWith({ fundIds: ['fa'] });

    await committeeService.list({}, ALL);
    expect(committees.listMinutes).toHaveBeenLastCalledWith({ fundIds: undefined });

    await refused(committeeService.list({ fundId: 'fb' }, A));
  });

  it('recusa ler, editar, fechar e corrigir a ata de outra gestora', async () => {
    committees.findMinute.mockResolvedValue({ id: 'm1', fundId: 'fb', status: 'rascunho' });

    await refused(committeeService.detail('m1', A));
    await refused(committeeService.update('m1', {}, A));
    await refused(committeeService.close('m1', 'aprovado', 'u', NOW, A));
    await refused(committeeService.correct('m1', 'u', A));
    expect(committees.updateDraft).not.toHaveBeenCalled();
    expect(committees.closeMinute).not.toHaveBeenCalled();
  });

  it('edita a ata do próprio fundo', async () => {
    committees.findMinute.mockResolvedValue({ id: 'm1', fundId: 'fa', status: 'rascunho' });
    committees.updateDraft.mockResolvedValue({ conflict: false });

    await committeeService.update('m1', { title: 'Novo título' }, A);

    expect(committees.updateDraft).toHaveBeenCalledTimes(1);
  });

  it('recusa abrir ata num fundo de outra gestora', async () => {
    const input = { fundId: 'fb', meetingDate: '2026-12-16', title: 'Ata', agenda: null };

    await refused(committeeService.create(input, 'u', A));
  });
});

describe('Simulador por gestora', () => {
  it('lista só os cenários dos fundos da gestora', async () => {
    sim.listScenarios.mockResolvedValue([]);

    await simulatorService.scenarios(null, A);
    expect(sim.listScenarios).toHaveBeenLastCalledWith(null, ['fa']);

    await simulatorService.scenarios(null, ALL);
    expect(sim.listScenarios).toHaveBeenLastCalledWith(null, undefined);
  });

  it('recusa listar os cenários de uma subclasse de outra gestora', async () => {
    trading.classInfo.mockResolvedValue({ classId: 'c-fb', fundId: 'fb' });

    await refused(simulatorService.scenarios('c-fb', A));
    expect(sim.listScenarios).not.toHaveBeenCalled();
  });

  it('recusa simular, abrir contexto e salvar cenário em subclasse de outra gestora', async () => {
    trading.classInfo.mockResolvedValue({ classId: 'c-fb', fundId: 'fb' });
    const scenario = { classId: 'c-fb', name: 'Cenário', note: null, trades: [], flows: [] };

    await refused(simulatorService.context('c-fb', null, NOW, A));
    await refused(simulatorService.run('c-fb', null, [], [], NOW, A));
    await refused(simulatorService.createScenario(scenario, 'u', A));
    expect(sim.createScenario).not.toHaveBeenCalled();
  });

  it('recusa editar e arquivar o cenário de outra gestora', async () => {
    sim.findScenario.mockResolvedValue({ id: 's1', fundId: 'fb', archivedAt: null });

    await refused(simulatorService.updateScenario('s1', {}, 'u', NOW, A));
    await refused(simulatorService.archiveScenario('s1', 'u', NOW, A));
    expect(sim.archiveScenario).not.toHaveBeenCalled();
  });
});
