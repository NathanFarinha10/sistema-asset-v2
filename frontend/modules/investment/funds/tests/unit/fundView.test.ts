import { describe, expect, it } from 'vitest';

import type { FundOverview } from '../../schemas/funds.schemas';
import {
  chosenClassId,
  defaultFundSubTab,
  fundStatus,
  fundSubTabs,
  isFundSubTab,
  isFundTab,
  isLate,
  pageClasses,
  positionStatus,
} from '../../utils/fundView';

const position = (fonte: string) => ({
  carteira_id: 'p',
  data: '2026-09-24',
  fonte,
  reconstrucao: fonte !== 'xml_anbima',
  pl: 1,
  cota: 1,
  cotas: 1,
  concilia: true,
});
const klass = (fonte: string | null, encerrada = false) => ({
  id: 'c',
  nome: 'Classe',
  tipo: 'unica',
  encerrada,
  ultima_carteira: fonte ? position(fonte) : null,
  dias_desde: 0,
  ultima_oficial: null,
});
const fund = (classes: FundOverview['classes'], pl: number | null = 10): FundOverview => ({
  id: 'f',
  cnpj: '1',
  nome: 'Fundo',
  gestora: null,
  administrador: null,
  pl,
  data_pl: pl === null ? null : '2026-09-24',
  pl_ausente: pl === null ? 'datas_diferentes' : null,
  classes,
});

describe('estado do dado dos fundos', () => {
  it('carteira do XML é oficial; memória de cálculo é manual', () => {
    expect(positionStatus(position('xml_anbima'))).toBe('official');
    expect(positionStatus(position('memoria_de_calculo'))).toBe('manual');
  });

  it('o PL do fundo só é oficial se todas as classes vivas vêm do administrador', () => {
    expect(fundStatus(fund([klass('xml_anbima'), klass('memoria_de_calculo', true)]))).toBe(
      'official'
    );
    expect(fundStatus(fund([klass('xml_anbima'), klass('memoria_de_calculo')]))).toBe('manual');
    expect(fundStatus(fund([klass('xml_anbima')], null))).toBeUndefined();
  });

  it('mais de uma semana sem carteira é atraso; só as abas com conteúdo existem', () => {
    expect(isLate(8)).toBe(true);
    expect(isLate(7)).toBe(false);
    expect(isLate(null)).toBe(false);
    expect(isFundTab('carteira')).toBe(true);
    expect(isFundTab('risco')).toBe(true);
    expect(isFundTab('resultados')).toBe(true);
    expect(isFundTab('governanca')).toBe(true);
    // O fundo não tem aba Cadastro: a ficha mora no Panorama.
    expect(isFundTab('cadastro')).toBe(false);
    expect(isFundTab('inexistente')).toBe(false);
  });

  it('a Governança tem a Agenda do fundo e o Histórico', () => {
    expect(fundSubTabs('governanca')).toEqual(['agenda', 'historico']);
    expect(defaultFundSubTab('governanca')).toBe('agenda');
    expect(isFundSubTab('governanca', 'historico')).toBe(true);
    expect(isFundSubTab('governanca', 'documentos')).toBe(false);
  });

  it('só as sub-abas com conteúdo existem, e a padrão é a primeira', () => {
    expect(fundSubTabs('risco')).toEqual(['indicadores', 'liquidez', 'enquadramento']);
    expect(fundSubTabs('resultados')).toEqual(['performance', 'demonstracoes']);
    expect(fundSubTabs('panorama')).toEqual([]);
    expect(fundSubTabs('analise')).toEqual(['composicao', 'vencimentos']);
    expect(defaultFundSubTab('risco')).toBe('indicadores');
    expect(defaultFundSubTab('resultados')).toBe('performance');
    expect(defaultFundSubTab('carteira')).toBe('posicao');
    expect(fundSubTabs('carteira')).toEqual([
      'posicao',
      'preco-medio',
      'comparacao',
      'provisoes',
      'taxas',
      'movimentacoes',
    ]);
    expect(defaultFundSubTab('panorama')).toBeUndefined();
    expect(isFundSubTab('risco', 'liquidez')).toBe(true);
    expect(isFundSubTab('risco', 'subordinacao-e-covenants-fidc')).toBe(false);
    expect(isFundSubTab('resultados', 'contabil')).toBe(false);
    expect(isFundSubTab('risco', undefined)).toBe(false);
    expect(isFundSubTab('carteira', 'indicadores')).toBe(false);
  });
});

describe('classe da página', () => {
  const classes = [
    { id: 'senior-i', encerrada: true },
    { id: 'senior-v', encerrada: false },
    { id: 'sub', encerrada: false },
    { id: 'mz', encerrada: false },
  ];

  it('a barra tem só as vivas, com a que carrega a carteira primeiro', () => {
    expect(pageClasses(classes, 'sub').map((c) => c.id)).toEqual(['sub', 'senior-v', 'mz']);
  });

  it('abre na que carrega a carteira; a pedida vale se estiver na barra', () => {
    expect(chosenClassId(classes, 'sub', null)).toBe('sub');
    expect(chosenClassId(classes, 'sub', 'mz')).toBe('mz');
    expect(chosenClassId(classes, 'sub', 'senior-i')).toBe('sub');
    expect(chosenClassId([{ id: 'x', encerrada: true }], null, null)).toBeNull();
  });
});
