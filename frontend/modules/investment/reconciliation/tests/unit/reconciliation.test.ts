import { describe, expect, it } from 'vitest';

import {
  ageLabel,
  buildBreaksQuery,
  buildInvestigationQuery,
  changeLabel,
  classLabel,
  eventLabel,
  fileCheckSummary,
  formatByUnit,
  formatDayMonth,
  investigationHref,
  neighborDate,
  parseIsoDate,
  parseSituation,
  parseView,
  policyTexts,
  provisionSide,
  runSummary,
  sealFor,
  ticketReference,
} from '../../utils/reconciliation';

describe('formatByUnit', () => {
  it('formata valor em moeda', () => {
    expect(formatByUnit(817815.12, 'valor').replace(/\s/g, ' ')).toBe('R$ 817.815,12');
  });
  it('formata quantidade, preço e cota com até 8 casas, sem zeros à direita', () => {
    expect(formatByUnit(1234.5, 'quantidade')).toBe('1.234,5');
    expect(formatByUnit(0.12345678, 'preco')).toBe('0,12345678');
    expect(formatByUnit(2.5, 'cota')).toBe('2,5');
  });
  it('mostra "—" quando não há número', () => {
    expect(formatByUnit(null, 'valor')).toBe('—');
    expect(formatByUnit(null, 'cota')).toBe('—');
  });
});

describe('leitura da URL', () => {
  it('cai na visão e na situação padrão quando o valor é desconhecido', () => {
    expect(parseView('qualquer')).toBe('quebras');
    expect(parseView(null)).toBe('quebras');
    expect(parseView('investigacao')).toBe('investigacao');
    expect(parseSituation('x')).toBe('aberta');
    expect(parseSituation('resolvida')).toBe('resolvida');
  });
  it('só aceita data ISO', () => {
    expect(parseIsoDate('2026-08-19')).toBe('2026-08-19');
    expect(parseIsoDate('19/08/2026')).toBeNull();
    expect(parseIsoDate(null)).toBeNull();
  });
});

describe('consultas', () => {
  it('monta a consulta das quebras, com a classe só quando escolhida', () => {
    expect(buildBreaksQuery('aberta', '').toString()).toBe('situacao=aberta');
    expect(buildBreaksQuery('justificada', 'c1').toString()).toBe(
      'situacao=justificada&classe_id=c1'
    );
  });
  it('monta a consulta da investigação, com a data só quando informada', () => {
    expect(buildInvestigationQuery('c1', null).toString()).toBe('classe_id=c1');
    expect(buildInvestigationQuery('c1', '2026-08-19').toString()).toBe(
      'classe_id=c1&data=2026-08-19'
    );
  });
  it('monta o endereço da investigação', () => {
    expect(investigationHref('/operacao/backoffice/reconciliacao', 'c1', '2026-08-19')).toBe(
      '/operacao/backoffice/reconciliacao?visao=investigacao&classe=c1&carteira=2026-08-19'
    );
    expect(investigationHref('/x', 'c1', null)).toBe('/x?visao=investigacao&classe=c1');
  });
});

describe('rótulos', () => {
  it('dá rótulo em português a cada evento e a cada mudança', () => {
    expect(eventLabel('pedido_de_justificativa')).toBe('Justificativa pedida');
    expect(eventLabel('resolvida')).toBe('Resolvida');
    expect(changeLabel('entrou')).toBe('entrou');
  });
  it('traduz o sentido da provisão', () => {
    expect(provisionSide('C')).toBe('A receber');
    expect(provisionSide('D')).toBe('A pagar');
    expect(provisionSide('Z')).toBe('Z');
  });
  it('lê a referência do chamado e ignora outras formas', () => {
    expect(ticketReference({ referencia: 'PROT-1' })).toBe('PROT-1');
    expect(ticketReference({ referencia: '  ' })).toBeNull();
    expect(ticketReference(null)).toBeNull();
    expect(ticketReference('texto')).toBeNull();
  });
});

describe('classLabel e sealFor', () => {
  it('junta fundo e classe', () => {
    expect(classLabel('DAMA', 'Sênior')).toBe('DAMA › Sênior');
    expect(classLabel(null, 'Sênior')).toBe('Sênior');
    expect(classLabel('DAMA', null)).toBe('DAMA');
  });
  it('traduz o selo do catálogo e ignora o desconhecido', () => {
    expect(sealFor('Oficial')).toBe('official');
    expect(sealFor('gerencial')).toBe('managerial');
    expect(sealFor('outro')).toBeNull();
  });
});

describe('idade da quebra', () => {
  it('mostra "desde dd/mm" e o número de carteiras quando há mais de uma', () => {
    expect(formatDayMonth('2026-08-19')).toBe('19/08');
    expect(ageLabel('2026-08-19', 1)).toBe('desde 19/08');
    expect(ageLabel('2026-08-19', 3)).toBe('desde 19/08 · 3 carteiras');
  });
});

describe('neighborDate', () => {
  const dates = ['2026-08-20', '2026-08-19', '2026-08-18'];
  it('vai ao dia anterior e ao próximo', () => {
    expect(neighborDate(dates, '2026-08-19', 'older')).toBe('2026-08-18');
    expect(neighborDate(dates, '2026-08-19', 'newer')).toBe('2026-08-20');
  });
  it('devolve nulo nas pontas e para data fora da lista', () => {
    expect(neighborDate(dates, '2026-08-18', 'older')).toBeNull();
    expect(neighborDate(dates, '2026-08-20', 'newer')).toBeNull();
    expect(neighborDate(dates, '2026-01-01', 'older')).toBeNull();
  });
});

describe('textos de resultado e política', () => {
  it('resume a execução', () => {
    expect(runSummary({ quebras: 0, novas: 0, mantidas: 0, resolvidas: 0 })).toBe(
      '0 quebras: o livro bate com o administrador.'
    );
    expect(runSummary({ quebras: 3, novas: 1, mantidas: 2, resolvidas: 4 })).toBe(
      '3 quebras: 1 novas, 2 mantidas, 4 resolvidas.'
    );
  });
  it('resume a conferência dos arquivos', () => {
    expect(fileCheckSummary({ classes: 3, carteiras: 59, novas: 3, mantidas: 0 })).toContain(
      '59 carteiras de 3 classes não fecham consigo mesmas'
    );
    expect(fileCheckSummary({ classes: 0, carteiras: 0, novas: 0, mantidas: 0 })).toContain(
      'fecham consigo mesmas'
    );
  });
  it('escreve a política de tolerância', () => {
    const texts = policyTexts({
      quantidade_relativa: 0.000001,
      preco_relativo: 0.0001,
      valor_piso: 1,
      valor_relativo: 0.0005,
      cota_pb: 1,
    });
    expect(texts.price).toBe('0,01%');
    expect(texts.quota).toBe('1 pb');
    expect(texts.value.replace(/\s/g, ' ')).toBe('R$ 1,00 ou 0,05%');
  });
});
