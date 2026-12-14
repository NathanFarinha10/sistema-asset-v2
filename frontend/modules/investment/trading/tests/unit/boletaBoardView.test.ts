import { describe, expect, it } from 'vitest';

import { boletaBoardSchema } from '../../schemas/trading.schemas';
import { boardQuery, parseBoardState, withBoardState } from '../../utils/boletaBoardView';

const boleta = {
  id: 'b1',
  tipo: 'compra',
  tipo_nome: 'Compra',
  data_operacao: '2026-12-10',
  data_liquidacao: '2026-12-11',
  liquidacao: 'liquidada',
  liquidacao_nome: 'Liquidada',
  fundo_id: 'f1',
  fundo_nome: 'Fundo Alfa',
  classe_id: 'c1',
  classe_nome: null,
  instrumento_id: 'i1',
  instrumento_nome: 'Debênture X',
  descricao: 'Compra de Debênture X',
  quantidade: 100,
  preco_unitario: 1000,
  custos: 50,
  valor_bruto: 100000,
  valor: 100050,
  contraparte: 'Corretora Y',
  origem: 'manual',
  origem_nome: 'Lançada à mão',
  documento: null,
  vinculo: 'cancelada',
  vinculo_nome: 'Cancelada',
  situacao: 'cancelada',
  editavel: false,
  revisoes: 0,
  operacao: null,
};

describe('contrato do quadro de boletas', () => {
  const board = {
    periodo: { de: '2026-11-10', ate: '2026-12-10' },
    hoje: '2026-12-10',
    limitado: false,
    resumo: { boletas: 0, sem_operacao: 0, a_liquidar: 0, canceladas: 1 },
    boletas: [boleta],
  };

  it('lê a boleta cancelada com origem, custos e valor líquido', () => {
    const parsed = boletaBoardSchema.parse(board);
    expect(parsed.resumo.canceladas).toBe(1);
    expect(parsed.boletas[0]).toMatchObject({ origem: 'manual', custos: 50, valor: 100050 });
  });

  it('recusa o que saiu com o livro: aplicação, resgate e estornada', () => {
    expect(
      boletaBoardSchema.safeParse({ ...board, boletas: [{ ...boleta, tipo: 'resgate' }] }).success
    ).toBe(false);
    expect(
      boletaBoardSchema.safeParse({ ...board, boletas: [{ ...boleta, vinculo: 'estornada' }] })
        .success
    ).toBe(false);
  });
});

describe('estado do quadro de boletas na URL', () => {
  it('sem nada na URL, tudo no padrão', () => {
    expect(parseBoardState(new URLSearchParams())).toEqual({
      from: '',
      to: '',
      fundId: '',
      link: 'todas',
    });
  });

  it('lê período, fundo e vínculo; ignora data e vínculo inválidos', () => {
    const ok = parseBoardState(
      new URLSearchParams('de=2026-12-01&ate=2026-12-12&fundo=f1&vinculo=sem_operacao')
    );
    expect(ok).toEqual({
      from: '2026-12-01',
      to: '2026-12-12',
      fundId: 'f1',
      link: 'sem_operacao',
    });
    const bad = parseBoardState(new URLSearchParams('de=ontem&vinculo=qualquer'));
    expect(bad.from).toBe('');
    expect(bad.link).toBe('todas');
  });

  it('aceita o vínculo cancelada e descarta os que saíram com o livro', () => {
    expect(parseBoardState(new URLSearchParams('vinculo=cancelada')).link).toBe('cancelada');
    expect(parseBoardState(new URLSearchParams('vinculo=estornada')).link).toBe('todas');
    expect(parseBoardState(new URLSearchParams('vinculo=fora_da_esteira')).link).toBe('todas');
  });

  it('a consulta da API leva só o que foi escolhido', () => {
    expect(boardQuery({ from: '', to: '', fundId: '', link: 'todas' })).toBe('');
    expect(boardQuery({ from: '2026-12-01', to: '', fundId: 'f1', link: 'ligada' })).toBe(
      'de=2026-12-01&fundo_id=f1&vinculo=ligada'
    );
  });

  it('voltar ao padrão tira o parâmetro da URL e guarda os outros', () => {
    const params = new URLSearchParams('de=2026-12-01&vinculo=ligada&fundo=f1');
    expect(withBoardState(params, { link: 'todas' }).toString()).toBe('de=2026-12-01&fundo=f1');
    expect(withBoardState(params, { from: '' }).toString()).toBe('vinculo=ligada&fundo=f1');
    expect(withBoardState(params, { fundId: 'f2' }).get('fundo')).toBe('f2');
  });
});
