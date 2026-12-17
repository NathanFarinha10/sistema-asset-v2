import { beforeEach, describe, expect, it, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  fundExists: vi.fn(),
  documentsOf: vi.fn(),
  userNames: vi.fn(),
}));

vi.mock('../../repositories/fundExtrasRepository', () => repo);
vi.mock('../../services/fundWriteService', () => ({ fundWriteService: {} }));

import { fundExtrasService } from '../../services/fundExtrasService';

const NOW = new Date('2026-12-17T15:00:00.000Z');

const document = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  fundId: 'f1',
  group: 'gestao',
  type: 'regulamento',
  title: 'Regulamento',
  refDate: new Date('2026-01-10T00:00:00.000Z'),
  counterparty: null,
  validTo: null,
  createdBy: null,
  createdAt: new Date('2026-01-10T12:00:00.000Z'),
  withdrawnAt: null,
  withdrawnBy: null,
  withdrawReason: null,
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  repo.fundExists.mockResolvedValue(true);
  repo.userNames.mockResolvedValue(new Map());
  repo.documentsOf.mockResolvedValue([
    document('atual'),
    document('antigo', { refDate: new Date('2024-01-10T00:00:00.000Z') }),
    document('fato', { group: 'comunicado', type: 'fato_relevante', title: 'Fato relevante' }),
    document('retirado', {
      type: 'politica',
      title: 'Política',
      withdrawnAt: new Date('2026-02-01T10:00:00.000Z'),
    }),
    document('vencido', {
      type: 'contrato_gestao',
      title: 'Contrato de gestão',
      validTo: new Date('2026-06-30T00:00:00.000Z'),
    }),
    document('contrato', {
      type: 'contrato_custodia',
      title: 'Contrato de custódia',
      validTo: new Date('2027-12-31T00:00:00.000Z'),
    }),
  ]);
});

describe('documentos do fundo no Cadastro', () => {
  it('por padrão traz só o que vale hoje', async () => {
    const result = await fundExtrasService.documents('f1', undefined, NOW);
    expect(result.documents.map((d) => d.id)).toEqual(['atual', 'contrato']);
  });

  it('conta o que ficou de fora, para o Cadastro avisar que está no Histórico', async () => {
    const result = await fundExtrasService.documents('f1', 'vigentes', NOW);
    expect(result.outside).toEqual({
      vencidos: 1,
      substituidos: 1,
      retirados: 1,
      comunicados: 1,
    });
  });

  it('"todos" traz tudo, cada um com a sua situação', async () => {
    const result = await fundExtrasService.documents('f1', 'todos', NOW);
    expect(result.documents).toHaveLength(6);
    expect(
      Object.fromEntries(result.documents.map((d) => [d.id, result.standingOf(d.id)])),
    ).toEqual({
      atual: 'sem_validade',
      antigo: 'substituido',
      fato: 'publicado',
      retirado: 'retirado',
      vencido: 'vencido',
      contrato: 'vigente',
    });
  });

  it('o fundo inexistente é 404', async () => {
    repo.fundExists.mockResolvedValue(false);
    await expect(fundExtrasService.documents('x', 'vigentes', NOW)).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
