import { describe, expect, it } from 'vitest';

import type { FundOverview } from '../../schemas/funds.schemas';
import { fundStatus, isFundTab, isLate, positionStatus } from '../../utils/fundView';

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
  livro: null,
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
    expect(isFundTab('risco')).toBe(false);
  });
});
