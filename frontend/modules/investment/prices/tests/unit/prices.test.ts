import { describe, expect, it } from 'vitest';

import type { PriceAsset, PriceTotals } from '../../schemas/prices.schemas';
import {
  buildAnnulBody,
  buildManualBody,
  canAnnulManual,
  categoryLabel,
  currentPriceText,
  defaultPriceDate,
  detailKey,
  differencePoints,
  emptyManualForm,
  filterAssets,
  filterCount,
  formatPoints,
  formatPrice,
  hrefWith,
  isoDate,
  manualOriginLabel,
  manualState,
  markLabel,
  markTone,
  observationScope,
  overviewKey,
  parseDecimal,
  parseDetailKey,
  parseFilter,
  parseOverviewKey,
  pendingRequestsText,
  portfoliosTitle,
  precedenceLabel,
  sourceLabel,
  uncatalogedText,
} from '../../utils/prices';

const asset = (name: string, marcas: string[]): PriceAsset => ({
  instrumento_id: name,
  nome: name,
  categoria: null,
  fundo_da_casa: false,
  preco: 10,
  fonte: 'xml_anbima',
  data: '2026-09-24',
  idade_dias: 0,
  preco_anterior: null,
  fonte_anterior: null,
  data_anterior: null,
  variacao_pct: null,
  marcas,
  valor_nas_carteiras: 100,
  carteiras: [],
});

const TOTALS: PriceTotals = {
  ativos: 4,
  com_preco: 3,
  sem_preco: 1,
  antigos: 2,
  fora_do_padrao: 1,
  manuais: 1,
};

describe('filtros', () => {
  const assets = [
    asset('A', []),
    asset('B', ['sem_preco']),
    asset('C', ['antigo', 'fora_do_padrao']),
    asset('D', ['manual', 'antigo']),
  ];

  it('lê o filtro da URL e cai em "todos" quando desconhecido', () => {
    expect(parseFilter('antigos')).toBe('antigos');
    expect(parseFilter('manuais')).toBe('manuais');
    expect(parseFilter('qualquer')).toBe('todos');
    expect(parseFilter(null)).toBe('todos');
  });

  it('filtra por marca e mantém a ordem da API', () => {
    expect(filterAssets(assets, 'todos')).toHaveLength(4);
    expect(filterAssets(assets, 'sem_preco').map((a) => a.nome)).toEqual(['B']);
    expect(filterAssets(assets, 'antigos').map((a) => a.nome)).toEqual(['C', 'D']);
    expect(filterAssets(assets, 'fora_do_padrao').map((a) => a.nome)).toEqual(['C']);
    expect(filterAssets(assets, 'manuais').map((a) => a.nome)).toEqual(['D']);
  });

  it('usa as contagens dos totais da API', () => {
    expect(filterCount(TOTALS, 'todos')).toBe(4);
    expect(filterCount(TOTALS, 'sem_preco')).toBe(1);
    expect(filterCount(TOTALS, 'antigos')).toBe(2);
    expect(filterCount(TOTALS, 'fora_do_padrao')).toBe(1);
    expect(filterCount(TOTALS, 'manuais')).toBe(1);
  });
});

describe('rótulos', () => {
  it('traduz a fonte e mostra o código quando desconhecida', () => {
    expect(sourceLabel('xml_anbima')).toBe('XML do administrador');
    expect(sourceLabel('memoria_de_calculo')).toBe('Memória de cálculo');
    expect(sourceLabel('manual')).toBe('Manual aprovado');
    expect(sourceLabel('fonte_nova')).toBe('fonte_nova');
    expect(sourceLabel(null)).toBe('—');
  });

  it('monta a ordem das fontes', () => {
    const label = precedenceLabel(['manual', 'xml_anbima', 'memoria_de_calculo']);
    expect(label).toBe('Manual aprovado › XML do administrador › Memória de cálculo');
  });

  it('dá nome e tom às marcas, com fallback para a desconhecida', () => {
    expect(markLabel('fora_do_padrao')).toBe('Fora do padrão');
    expect(markLabel('marca_nova')).toBe('marca_nova');
    expect(markTone('sem_preco')).toBe('alert');
    expect(markTone('antigo')).toBe('alert');
    expect(markTone('fora_do_padrao')).toBe('alert');
    expect(markTone('manual')).toBe('accent');
    expect(markTone('marca_nova')).toBe('muted');
  });

  it('humaniza a categoria', () => {
    expect(categoryLabel('cota_fundo')).toBe('Cota de fundo');
    expect(categoryLabel(null)).toBe('—');
  });

  it('mostra "Manual aprovado" na observação sem fundo', () => {
    expect(observationScope(null, null)).toBe('Manual aprovado');
    expect(observationScope('Fundo X', 'Classe única')).toBe('Fundo X › Classe única');
    expect(observationScope('Fundo X', null)).toBe('Fundo X');
  });

  it('lista as carteiras como "fundo › classe: valor"', () => {
    const text = portfoliosTitle([
      { classe_id: '1', fundo: 'Fundo A', classe: 'Sênior', valor: 10 },
      { classe_id: '2', fundo: 'Fundo B', classe: null, valor: 20 },
    ]);
    const lines = text.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Fundo A › Sênior: ');
    expect(lines[1]).toContain('Fundo B: ');
  });

  it('escreve os avisos no singular e no plural', () => {
    expect(pendingRequestsText(1)).toContain('1 pedido de preço aguarda');
    expect(pendingRequestsText(3)).toContain('3 pedidos de preço aguardam');
    expect(uncatalogedText(1, 100)).toContain('1 linha sem ativo do cadastro');
    expect(uncatalogedText(10, 1909394)).toContain('10 linhas sem ativo do cadastro');
    expect(uncatalogedText(10, 1909394)).toMatch(/ficam fora: case-as em$/);
  });

  it('descreve o preço vigente', () => {
    expect(currentPriceText({ preco: null, fonte: null, data: null })).toBe(
      'Este ativo está sem preço hoje.'
    );
    expect(currentPriceText({ preco: 43.7, fonte: 'manual', data: '2026-09-24' })).toBe(
      'Preço vigente: 43,70, Manual aprovado, em 24/09/2026.'
    );
  });
});

describe('números', () => {
  it('formata o preço com 2 a 6 casas', () => {
    expect(formatPrice(43.7)).toBe('43,70');
    expect(formatPrice(0.012345)).toBe('0,012345');
    expect(formatPrice(null)).toBe('—');
  });

  it('formata a variação em pontos, com sinal e sem cor', () => {
    expect(formatPoints(-0.7946)).toBe('-0,79%');
    expect(formatPoints(1.2)).toBe('+1,20%');
    expect(formatPoints(0)).toBe('0,00%');
    expect(formatPoints(null)).toBe('—');
  });

  it('calcula a diferença contra o preço vigente', () => {
    expect(differencePoints(110, 100)).toBeCloseTo(10);
    expect(differencePoints(90, 100)).toBeCloseTo(-10);
    expect(differencePoints(null, 100)).toBeNull();
    expect(differencePoints(110, null)).toBeNull();
    expect(differencePoints(110, 0)).toBeNull();
  });
});

describe('parseDecimal', () => {
  it('lê vírgula decimal e ponto de milhar', () => {
    expect(parseDecimal('43,70')).toBe(43.7);
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('1.234.567,8')).toBe(1234567.8);
    expect(parseDecimal('R$ 1.000,00')).toBe(1000);
  });

  it('lê ponto decimal quando não há vírgula', () => {
    expect(parseDecimal('44.05')).toBe(44.05);
    expect(parseDecimal('44')).toBe(44);
  });

  it('devolve nulo para vazio, negativo e texto', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('   ')).toBeNull();
    expect(parseDecimal('-5')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
  });
});

describe('datas', () => {
  it('escreve o dia local como AAAA-MM-DD', () => {
    expect(isoDate(new Date(2026, 10, 16))).toBe('2026-11-16');
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('usa a data da faixa, ou hoje quando ela falta ou é futura', () => {
    expect(defaultPriceDate('2026-09-24', '2026-11-16')).toBe('2026-09-24');
    expect(defaultPriceDate(null, '2026-11-16')).toBe('2026-11-16');
    expect(defaultPriceDate('2026-12-31', '2026-11-16')).toBe('2026-11-16');
  });
});

describe('chaves e endereços', () => {
  it('guarda a data da faixa na chave da visão geral', () => {
    expect(parseOverviewKey(overviewKey(3, '2026-09-24'))).toBe('2026-09-24');
    expect(parseOverviewKey(overviewKey(3, null))).toBeNull();
  });

  it('guarda o ativo e a data na chave do detalhe', () => {
    expect(parseDetailKey(detailKey('abc', 2, '2026-09-24'))).toEqual({
      id: 'abc',
      asOf: '2026-09-24',
    });
    expect(parseDetailKey(detailKey('abc', 2, null))).toEqual({ id: 'abc', asOf: null });
    expect(parseDetailKey('outra')).toEqual({ id: '', asOf: null });
  });

  it('muda só o parâmetro pedido e preserva os da faixa', () => {
    const search = 'data=2026-09-24&conhecido=2026-09-25';
    expect(hrefWith('/p', search, { filtro: 'antigos' })).toBe(
      '/p?data=2026-09-24&conhecido=2026-09-25&filtro=antigos'
    );
    expect(hrefWith('/p', 'ativo=1&data=2026-09-24', { ativo: null })).toBe('/p?data=2026-09-24');
    expect(hrefWith('/p', 'ativo=1', { ativo: null })).toBe('/p');
  });
});

describe('preço manual', () => {
  const valid = { anulado_em: null, pedido_de_anulacao_id: null };
  const pending = { anulado_em: null, pedido_de_anulacao_id: 'p1' };
  const annulled = { anulado_em: '2026-11-16T12:00:00.000Z', pedido_de_anulacao_id: null };

  it('classifica a situação', () => {
    expect(manualState(valid)).toBe('valid');
    expect(manualState(pending)).toBe('annul_pending');
    expect(manualState(annulled)).toBe('annulled');
  });

  it('só oferece anular a quem escreve, no vigente e sem pedido aberto', () => {
    expect(canAnnulManual(valid, true)).toBe(true);
    expect(canAnnulManual(valid, false)).toBe(false);
    expect(canAnnulManual(pending, true)).toBe(false);
    expect(canAnnulManual(annulled, true)).toBe(false);
  });

  it('diz quem pediu e quem aprovou', () => {
    expect(manualOriginLabel({ pedido_por: 'Fulano', aprovado_por: 'Beltrano' })).toBe(
      'Pedido por Fulano, aprovado por Beltrano'
    );
    expect(manualOriginLabel({ pedido_por: 'Fulano', aprovado_por: null })).toBe(
      'Pedido por Fulano'
    );
  });
});

describe('buildManualBody', () => {
  const today = '2026-11-16';
  const form = {
    ...emptyManualForm('abc', '2026-09-24'),
    price: '1.234,56',
    reason: 'Fonte fora do ar; preço da corretora.',
  };

  it('monta o corpo do pedido', () => {
    const built = buildManualBody(form, today);
    expect(built).toEqual({
      ok: true,
      body: {
        instrumento_id: 'abc',
        data: '2026-09-24',
        preco: 1234.56,
        motivo: 'Fonte fora do ar; preço da corretora.',
      },
    });
  });

  it('aponta o primeiro problema', () => {
    const message = (change: Partial<typeof form>) => {
      const built = buildManualBody({ ...form, ...change }, today);
      return built.ok ? null : built.message;
    };
    expect(message({ instrumentId: '' })).toBe('Escolha o ativo.');
    expect(message({ date: '' })).toBe('Informe a data do preço.');
    expect(message({ date: '2026-11-17' })).toBe('A data do preço não pode ser futura.');
    expect(message({ price: 'abc' })).toContain('Informe o preço');
    expect(message({ price: '0' })).toBe('O preço deve ser maior que zero.');
    expect(message({ reason: 'curto' })).toContain('mínimo de 10 caracteres');
  });

  it('aceita a data de hoje', () => {
    expect(buildManualBody({ ...form, date: today }, today).ok).toBe(true);
  });
});

describe('buildAnnulBody', () => {
  it('exige o motivo', () => {
    expect(buildAnnulBody('curto').ok).toBe(false);
    expect(buildAnnulBody('  preço digitado errado  ')).toEqual({
      ok: true,
      body: { motivo: 'preço digitado errado' },
    });
  });
});
