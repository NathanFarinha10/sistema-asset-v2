import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.fn();
vi.mock('@/shared/lib/api', () => ({ apiFetch: (...args: unknown[]) => apiFetch(...args) }));

import { boletaFormSchema } from '../../schemas/movements.schemas';
import {
  annulMovement,
  cancelBoleta,
  listMovements,
  postBoleta,
} from '../../services/movements.service';
import { addWeekdays, parseDecimalInput } from '../../utils/boletaInput';

describe('entrada da boleta', () => {
  it('lê número com vírgula decimal e ponto de milhar', () => {
    expect(parseDecimalInput('1.234,56')).toBe(1234.56);
    expect(parseDecimalInput('10')).toBe(10);
    expect(parseDecimalInput('1.000')).toBe(1000);
    expect(parseDecimalInput('12.345.678')).toBe(12345678);
    expect(parseDecimalInput('8.05')).toBe(8.05);
    expect(parseDecimalInput('8,05')).toBe(8.05);
    expect(parseDecimalInput('')).toBeNaN();
    expect(parseDecimalInput('abc')).toBeNaN();
  });

  it('soma dias úteis sem contar o fim de semana', () => {
    expect(addWeekdays('2026-12-11', 2)).toBe('2026-12-15');
    expect(addWeekdays('2026-12-14', 2)).toBe('2026-12-16');
  });
});

describe('formulário da boleta', () => {
  const valid = {
    classe_id: 'c1',
    tipo: 'compra' as const,
    data_operacao: '2026-12-10',
    data_liquidacao: '2026-12-14',
    instrumento_id: 'i1',
    quantidade: 100,
    preco: 10,
    custos: 0,
    documento: { tipo: 'nota_de_corretagem' as const, numero: null, observacao: null },
  };

  it('aceita compra e venda com ativo, e recusa aplicação (vai pelos fluxos de capital)', () => {
    expect(boletaFormSchema.safeParse(valid).success).toBe(true);
    expect(boletaFormSchema.safeParse({ ...valid, tipo: 'venda' }).success).toBe(true);
    expect(boletaFormSchema.safeParse({ ...valid, tipo: 'aplicacao' }).success).toBe(false);
  });

  it('pede o ativo e não deixa a liquidação antes da operação', () => {
    expect(boletaFormSchema.safeParse({ ...valid, instrumento_id: '' }).success).toBe(false);
    expect(boletaFormSchema.safeParse({ ...valid, data_liquidacao: '2026-12-09' }).success).toBe(
      false
    );
    expect(boletaFormSchema.safeParse({ ...valid, data_liquidacao: null }).success).toBe(true);
  });
});

describe('serviço de movimentações', () => {
  beforeEach(() => apiFetch.mockReset());

  it('lista as movimentações do fundo e da classe', async () => {
    apiFetch.mockResolvedValue({
      limitado: false,
      movimentacoes: [
        {
          id: 'm1',
          fundo_id: 'f1',
          fundo_nome: 'FUNDO',
          classe_id: 'c1',
          classe_nome: null,
          instrumento_id: null,
          instrumento_nome: null,
          ativo: 'PETR4',
          sentido: 'compra',
          sentido_nome: 'Compra',
          data: '2026-12-10',
          quantidade: 20,
          preco: 10,
          valor: 200,
          origem: 'leitura_do_xml',
          origem_nome: 'Leitura do XML',
          boleta: null,
          carteira_id: 'p1',
          nota: null,
          registrada_em: '2026-12-11T10:00:00.000Z',
          anulada_em: null,
          motivo_anulacao: null,
        },
      ],
    });
    const result = await listMovements(new URLSearchParams({ fundo_id: 'f1', classe_id: 'c1' }));
    expect(result.movimentacoes[0].ativo).toBe('PETR4');
    expect(apiFetch.mock.calls[0][0]).toBe('/investment/movements?fundo_id=f1&classe_id=c1');
  });

  it('anula a movimentação com o motivo', async () => {
    apiFetch.mockResolvedValue({ anulada: true });
    await annulMovement('m1', 'Lida errada');
    const [url, options] = apiFetch.mock.calls[0];
    expect(url).toBe('/investment/movements/m1/annul');
    expect(JSON.parse(options.body)).toEqual({ motivo: 'Lida errada' });
  });

  it('registra e cancela boleta', async () => {
    apiFetch.mockResolvedValue({ id: 'b1' });
    await expect(
      postBoleta({
        classe_id: 'c1',
        tipo: 'compra',
        data_operacao: '2026-12-10',
        data_liquidacao: null,
        instrumento_id: 'i1',
        quantidade: 1,
        preco: 1,
        custos: 0,
        documento: { tipo: 'outro', numero: null, observacao: null },
      })
    ).resolves.toBe('b1');
    expect(apiFetch.mock.calls[0][0]).toBe('/investment/movements/boletas');
    await cancelBoleta('b1', 'Duplicada');
    expect(apiFetch.mock.calls[1][0]).toBe('/investment/movements/boletas/b1/cancel');
  });
});
