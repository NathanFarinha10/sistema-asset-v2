import { beforeEach, describe, expect, it, vi } from 'vitest';

const opinions = vi.hoisted(() => ({
  listOpinions: vi.fn(),
  findOpinion: vi.fn(),
  boletaOrigin: vi.fn(),
  operationOrigin: vi.fn(),
  createOpinion: vi.fn(),
  updateOpinion: vi.fn(),
  signOpinion: vi.fn(),
  cancelOpinion: vi.fn(),
}));
const repository = vi.hoisted(() => ({
  fundExists: vi.fn(),
  fundNames: vi.fn(),
  userNames: vi.fn(),
}));
vi.mock('../../repositories/opinionRepository', () => opinions);
vi.mock('../../repositories/tradingRepository', () => repository);

import {
  cancelOpinionBodySchema,
  newOpinionBodySchema,
  opinionPatchBodySchema,
} from '../../schemas/opinionSchemas';
import { opinionService } from '../../services/opinionService';

const NOW = new Date('2026-12-15T15:00:00.000Z');
const FUND = '11111111-1111-4111-8111-111111111111';
const OTHER_FUND = '22222222-2222-4222-8222-222222222222';
const BOLETA = '33333333-3333-4333-8333-333333333333';
const OPERATION = '44444444-4444-4444-8444-444444444444';

const doc = (text: string) =>
  JSON.stringify({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  });

async function code(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code;
  }
  return undefined;
}

beforeEach(() => {
  Object.values(opinions).forEach((fn) => fn.mockReset());
  Object.values(repository).forEach((fn) => fn.mockReset());
  repository.fundExists.mockResolvedValue(true);
  opinions.createOpinion.mockResolvedValue('p1');
});

describe('pedir parecer do gestor', () => {
  it('a boleta de origem dá o fundo e o título padrão', async () => {
    opinions.boletaOrigin.mockResolvedValue({
      id: BOLETA,
      fundId: FUND,
      description: 'Compra de PETR4',
    });
    const id = await opinionService.create(
      newOpinionBodySchema.parse({ boleta_id: BOLETA, observacao: 'Preço acima do mercado?' }),
      'u1',
      NOW,
    );
    expect(id).toBe('p1');
    expect(opinions.createOpinion).toHaveBeenCalledWith({
      fundId: FUND,
      title: 'Parecer do gestor: Compra de PETR4',
      requestNote: 'Preço acima do mercado?',
      content: null,
      boletaId: BOLETA,
      operationId: null,
      requestedBy: 'u1',
      now: NOW,
    });
  });

  it('a operação da esteira dá o fundo e o título; o título dado vale mais', async () => {
    opinions.operationOrigin.mockResolvedValue({
      id: OPERATION,
      fundId: FUND,
      assetLabel: 'CRI X',
      side: 'compra',
    });
    await opinionService.create(
      newOpinionBodySchema.parse({ operacao_id: OPERATION, titulo: 'Sobre o CRI X' }),
      'u1',
      NOW,
    );
    expect(opinions.createOpinion.mock.calls[0][0]).toMatchObject({
      fundId: FUND,
      title: 'Sobre o CRI X',
      operationId: OPERATION,
    });
  });

  it('só com o fundo, nasce solto; recusa fundo que diverge da origem e fundo inexistente', async () => {
    await opinionService.create(newOpinionBodySchema.parse({ fundo_id: FUND }), 'u1', NOW);
    expect(opinions.createOpinion.mock.calls[0][0]).toMatchObject({
      fundId: FUND,
      title: 'Parecer do gestor',
    });

    opinions.boletaOrigin.mockResolvedValue({ id: BOLETA, fundId: FUND, description: 'x' });
    expect(
      await code(
        opinionService.create(
          newOpinionBodySchema.parse({ boleta_id: BOLETA, fundo_id: OTHER_FUND }),
          'u1',
          NOW,
        ),
      ),
    ).toBe('FUNDO_DIVERGENTE');

    repository.fundExists.mockResolvedValue(false);
    expect(
      await code(opinionService.create(newOpinionBodySchema.parse({ fundo_id: FUND }), 'u1', NOW)),
    ).toBe('FUNDO_NAO_ENCONTRADO');
  });

  it('o corpo pede de onde é o parecer', () => {
    expect(newOpinionBodySchema.safeParse({}).success).toBe(false);
    expect(newOpinionBodySchema.safeParse({ fundo_id: FUND }).success).toBe(true);
  });
});

describe('redigir e assinar', () => {
  const open = { id: 'p1', status: 'solicitado', content: doc('Concordo com a operação.') };

  it('o gestor salva o rascunho enquanto o parecer está aguardando', async () => {
    opinions.findOpinion.mockResolvedValue(open);
    opinions.updateOpinion.mockResolvedValue(true);
    await opinionService.save('p1', { content: doc('Texto') }, 'gestor', NOW);
    expect(opinions.updateOpinion).toHaveBeenCalledWith(
      'p1',
      { content: doc('Texto') },
      'gestor',
      NOW,
    );
  });

  it('assinado ou cancelado não muda mais, nem o texto nem a assinatura', async () => {
    for (const status of ['assinado', 'cancelado']) {
      opinions.findOpinion.mockResolvedValue({ ...open, status });
      expect(await code(opinionService.save('p1', { title: 'Outro' }, 'g', NOW))).toBe(
        'PARECER_ENCERRADO',
      );
      expect(await code(opinionService.sign('p1', 'g', NOW))).toBe('PARECER_ENCERRADO');
      expect(await code(opinionService.cancel('p1', 'Não precisa mais', 'g', NOW))).toBe(
        'PARECER_ENCERRADO',
      );
    }
    expect(opinions.updateOpinion).not.toHaveBeenCalled();
    expect(opinions.signOpinion).not.toHaveBeenCalled();
  });

  it('assina com o texto escrito; sem texto, não assina', async () => {
    opinions.findOpinion.mockResolvedValue(open);
    opinions.signOpinion.mockResolvedValue(true);
    await opinionService.sign('p1', 'gestor', NOW);
    expect(opinions.signOpinion).toHaveBeenCalledWith('p1', 'gestor', NOW);

    opinions.findOpinion.mockResolvedValue({ ...open, content: null });
    expect(await code(opinionService.sign('p1', 'gestor', NOW))).toBe('PARECER_SEM_TEXTO');
    opinions.findOpinion.mockResolvedValue({
      ...open,
      content: JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] }),
    });
    expect(await code(opinionService.sign('p1', 'gestor', NOW))).toBe('PARECER_SEM_TEXTO');
  });

  it('quem perde a corrida (já assinado por outro) recebe o aviso de encerrado', async () => {
    opinions.findOpinion.mockResolvedValue(open);
    opinions.signOpinion.mockResolvedValue(false);
    expect(await code(opinionService.sign('p1', 'gestor', NOW))).toBe('PARECER_ENCERRADO');
  });

  it('parecer que não existe', async () => {
    opinions.findOpinion.mockResolvedValue(null);
    expect(await code(opinionService.sign('p1', 'g', NOW))).toBe('PARECER_NAO_ENCONTRADO');
    expect(await code(opinionService.detail('p1'))).toBe('PARECER_NAO_ENCONTRADO');
  });
});

describe('cancelar o pedido', () => {
  it('cancela o que ainda espera o gestor, com o motivo', async () => {
    opinions.findOpinion.mockResolvedValue({ id: 'p1', status: 'solicitado', content: null });
    opinions.cancelOpinion.mockResolvedValue(true);
    await opinionService.cancel('p1', 'Pedido em duplicidade', 'u1', NOW);
    expect(opinions.cancelOpinion).toHaveBeenCalledWith('p1', 'u1', 'Pedido em duplicidade', NOW);
  });

  it('os corpos conferem o motivo e o formato do texto', () => {
    expect(cancelOpinionBodySchema.safeParse({ motivo: 'x' }).success).toBe(false);
    expect(opinionPatchBodySchema.safeParse({ conteudo: '{"type":"x"}' }).success).toBe(false);
    expect(opinionPatchBodySchema.parse({ conteudo: doc('ok') }).conteudo).toBe(doc('ok'));
    expect(opinionPatchBodySchema.parse({}).conteudo).toBeUndefined();
  });
});
