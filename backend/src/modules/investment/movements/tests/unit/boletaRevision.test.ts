import { describe, expect, it } from 'vitest';

import { boletaChanges, lockedChanges, type BoletaSnapshot } from '../../utils/boletaRevision';

const base: BoletaSnapshot = {
  tipo: 'compra',
  data_operacao: '2026-12-10',
  data_liquidacao: null,
  classe_id: 'c1',
  instrumento_id: 'i1',
  quantidade: 100,
  preco: 10.5,
  custos: 0,
  contraparte: null,
  descricao: 'Compra de PETR4',
  documento: { tipo: 'nota_de_corretagem', numero: '123', observacao: null },
};

describe('correção de boleta: o que mudou', () => {
  it('lista só os campos diferentes, com o antes e o depois', () => {
    const changes = boletaChanges(base, { ...base, preco: 11, custos: 5 });
    expect(changes.fields).toEqual(['preco', 'custos']);
    expect(changes.before).toEqual({ preco: 10.5, custos: 0 });
    expect(changes.after).toEqual({ preco: 11, custos: 5 });
  });

  it('compara o documento pelo conteúdo, não pela referência', () => {
    const same = boletaChanges(base, { ...base, documento: { ...base.documento! } });
    expect(same.fields).toEqual([]);
    const other = boletaChanges(base, {
      ...base,
      documento: { tipo: 'nota_de_corretagem', numero: '124', observacao: null },
    });
    expect(other.fields).toEqual(['documento']);
  });

  it('a boleta ligada a uma operação trava tipo, classe e ativo, e solta o resto', () => {
    expect(lockedChanges(['preco', 'quantidade', 'data_operacao'])).toEqual([]);
    expect(lockedChanges(['tipo', 'preco', 'instrumento_id', 'classe_id'])).toEqual([
      'tipo',
      'instrumento_id',
      'classe_id',
    ]);
  });
});
