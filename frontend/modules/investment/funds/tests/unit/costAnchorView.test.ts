import { describe, expect, it } from 'vitest';

import type { CostAnchorRecord } from '../../schemas/funds.schemas';
import {
  buildAnchorBody,
  costGap,
  costOrigin,
  instrumentsWithAnchor,
  type AnchorDraft,
} from '../../utils/costAnchorView';

const draft = (over: Partial<AnchorDraft> = {}): AnchorDraft => ({
  classId: 'c1',
  instrumentId: 'i1',
  description: 'ARRI11',
  date: '2026-06-01',
  quantity: '1.268.665',
  price: '9,5',
  reason: 'Nota de corretagem de 2024',
  today: '2026-12-15',
  ...over,
});

const record = (over: Partial<CostAnchorRecord>): CostAnchorRecord => ({
  id: 'a1',
  classe_id: 'c1',
  instrumento_id: 'i1',
  descricao: 'ARRI11',
  data_base: '2026-06-01',
  quantidade: 100,
  preco_medio: 9.5,
  motivo: 'Nota',
  registrado_em: '2026-12-14T12:00:00.000Z',
  registrado_por: 'Analista',
  situacao: 'vigente',
  anulado_em: null,
  anulado_por: null,
  motivo_anulacao: null,
  ...over,
});

describe('preço médio informado: o que a tela escreve', () => {
  it('diz de onde saiu o custo, e o traço quando não há', () => {
    expect(costOrigin({ custo_situacao: 'calculado', custo_base: 'preco_medio_informado' })).toBe(
      'Preço médio informado'
    );
    expect(costOrigin({ custo_situacao: 'calculado', custo_base: 'primeira_carteira' })).toBe(
      'Primeira carteira com o ativo'
    );
    expect(costOrigin({ custo_situacao: 'quantidade_nao_explicada', custo_base: null })).toBe('—');
  });

  it('a razão do ativo sem custo vem do motor; com custo, não há razão', () => {
    expect(costGap({ custo_situacao: 'calculado' })).toBeNull();
    expect(costGap({ custo_situacao: 'quantidade_nao_explicada' })).toContain(
      'sem compra, venda ou evento decidido'
    );
  });

  it('só o lançamento vigente conta como preço médio do ativo', () => {
    const set = instrumentsWithAnchor([
      record({ instrumento_id: 'i1' }),
      record({ id: 'a2', instrumento_id: 'i2', situacao: 'anulado' }),
    ]);
    expect(set.has('i1')).toBe(true);
    expect(set.has('i2')).toBe(false);
  });
});

describe('preço médio informado: o que a pessoa digita', () => {
  it('monta o corpo da API com o número brasileiro lido', () => {
    expect(buildAnchorBody(draft())).toEqual({
      classe_id: 'c1',
      instrumento_id: 'i1',
      descricao: 'ARRI11',
      data_base: '2026-06-01',
      quantidade: 1268665,
      preco_medio: 9.5,
      motivo: 'Nota de corretagem de 2024',
    });
  });

  it('recusa com a mensagem que a pessoa lê', () => {
    expect(() => buildAnchorBody(draft({ date: '' }))).toThrow('Informe a data-base.');
    expect(() => buildAnchorBody(draft({ date: '2026-12-16' }))).toThrow(
      'A data-base não pode ser futura.'
    );
    expect(() => buildAnchorBody(draft({ quantity: '0' }))).toThrow('Informe a quantidade');
    expect(() => buildAnchorBody(draft({ quantity: 'abc' }))).toThrow('Informe a quantidade');
    expect(() => buildAnchorBody(draft({ price: '' }))).toThrow('Informe o preço médio');
    expect(() => buildAnchorBody(draft({ price: '-3' }))).toThrow('Informe o preço médio');
    expect(() => buildAnchorBody(draft({ reason: ' a ' }))).toThrow('Diga de onde vem');
    expect(() => buildAnchorBody(draft({ classId: null }))).toThrow('não tem subclasse');
  });

  it('a data-base de hoje vale', () => {
    expect(buildAnchorBody(draft({ date: '2026-12-15' })).data_base).toBe('2026-12-15');
  });
});
