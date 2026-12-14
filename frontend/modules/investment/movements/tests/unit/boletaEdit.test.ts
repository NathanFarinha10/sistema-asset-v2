import { describe, expect, it } from 'vitest';

import {
  buildEditBody,
  describeRevision,
  draftOf,
  type EditableBoleta,
} from '../../utils/boletaEdit';

const BOLETA: EditableBoleta = {
  id: 'b1',
  tipo: 'compra',
  classeId: 'c1',
  instrumentoId: 'i1',
  dataOperacao: '2026-12-10',
  dataLiquidacao: '2026-12-14',
  quantidade: 100,
  preco: 10,
  custos: 0,
  contraparte: null,
};

describe('buildEditBody', () => {
  it('sem mudança, o corpo é vazio', () => {
    expect(buildEditBody(BOLETA, draftOf(BOLETA))).toEqual({});
  });

  it('leva só o que mudou', () => {
    const draft = { ...draftOf(BOLETA), preco: 10.5, custos: 3 };
    expect(buildEditBody(BOLETA, draft)).toEqual({ preco: 10.5, custos: 3 });
  });

  it('limpa a liquidação e a contraparte com null', () => {
    const original = { ...BOLETA, contraparte: 'XP' };
    const draft = { ...draftOf(original), dataLiquidacao: '', contraparte: ' ' };
    expect(buildEditBody(original, draft)).toEqual({ data_liquidacao: null, contraparte: null });
  });

  it('troca o ativo só quando é outro', () => {
    expect(buildEditBody(BOLETA, { ...draftOf(BOLETA), instrumentoId: 'i2' })).toEqual({
      instrumento_id: 'i2',
    });
  });
});

describe('describeRevision', () => {
  it('mostra antes e depois de cada campo mudado', () => {
    const lines = describeRevision({ tipo: 'compra', custos: 0 }, { tipo: 'venda', custos: 5 });
    expect(lines.map((l) => [l.label, l.before, l.after])).toEqual([
      ['Tipo', 'Compra', 'Venda'],
      ['Custos', expect.any(String), expect.any(String)],
    ]);
  });

  it('campo vazio aparece como traço', () => {
    const [line] = describeRevision({ contraparte: null }, { contraparte: 'XP' });
    expect(line.before).toBe('—');
    expect(line.after).toBe('XP');
  });
});
