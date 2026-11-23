import { describe, expect, it } from 'vitest';

import type { ClassEvolution } from '../../schemas/funds.schemas';
import {
  feeLabel,
  classIsin,
  millionsTick,
  pickEvolutionClass,
  quotaNote,
  returnLabel,
  sourceCounts,
  termPair,
} from '../../utils/panoramaView';

const klass = (id: string, patch: Partial<ClassEvolution> = {}): ClassEvolution => ({
  id,
  nome: id,
  encerrada: false,
  retorno_acumulado: null,
  pontos: [{ data: '2026-09-01', pl: 100, cota: 1, fonte: 'xml_anbima' }],
  pagamentos: { quantidade: 0, total: 0, sem_valor: 0 },
  ...patch,
});

describe('classe do gráfico', () => {
  it('fica com a pedida quando ela tem série', () => {
    expect(pickEvolutionClass([klass('a'), klass('b')], 'b')?.id).toBe('b');
  });

  it('sem pedido, a primeira viva com série; a encerrada só se não houver outra', () => {
    const closed = klass('fechada', { encerrada: true });
    expect(pickEvolutionClass([closed, klass('viva')], null)?.id).toBe('viva');
    expect(pickEvolutionClass([closed], null)?.id).toBe('fechada');
    expect(pickEvolutionClass([klass('vazia', { pontos: [] })], null)).toBeNull();
  });
});

describe('textos do Panorama', () => {
  it('tique do PL em milhões', () => {
    expect(millionsTick(0)).toBe('0');
    expect(millionsTick(6_500_000)).toBe('6,5 mi');
    expect(millionsTick(26_000_000)).toBe('26 mi');
    expect(millionsTick(500_000)).toBe('500 mil');
  });

  it('a nota da cota conta os pagamentos e lembra que o retorno usa a cota ajustada', () => {
    expect(quotaNote({ quantidade: 0, total: 0, sem_valor: 0 })).toBe(
      'Cota patrimonial como divulgada. A rentabilidade usa a cota ajustada por eventos.'
    );
    const note = quotaNote({ quantidade: 2, total: 4_899_999.92, sem_valor: 1 });
    expect(note).toContain('2 pagamentos ao cotista no período (R$');
    expect(note).toContain('4.899.999,92');
    expect(note).toContain('1 sem valor informado, fora do total');
    expect(quotaNote({ quantidade: 1, total: 10, sem_valor: 0 })).toContain(
      '1 pagamento ao cotista no período'
    );
  });

  it('o retorno vira "total" quando houve pagamento ao cotista', () => {
    expect(returnLabel({ quantidade: 0, total: 0, sem_valor: 0 })).toBe(
      'Retorno acumulado no período'
    );
    expect(returnLabel({ quantidade: 2, total: 9, sem_valor: 0 })).toBe('Retorno total no período');
  });

  it('conta os dias por fonte', () => {
    expect(
      sourceCounts([
        { data: '2026-09-01', pl: 1, cota: 1, fonte: 'xml_anbima' },
        { data: '2026-09-02', pl: 1, cota: 1, fonte: 'memoria_de_calculo' },
        { data: '2026-09-03', pl: 1, cota: 1, fonte: 'memoria_de_calculo' },
      ])
    ).toEqual({ official: 1, manual: 2 });
  });

  it('prazos e taxas', () => {
    expect(termPair(0, 30, 'uteis')).toBe('D+0 úteis / D+30 úteis');
    expect(termPair(null, 5, null)).toBe('— / D+5');
    expect(termPair(null, null, 'uteis')).toBeNull();
    expect(feeLabel(1.5)).toBe('1,50% a.a.');
    expect(feeLabel(null)).toBeNull();
  });

  it('o ISIN da ficha só quando há uma classe viva', () => {
    const cls = (isin: string, encerrada = false) => ({
      id: isin,
      nome: isin,
      tipo: 'unica',
      encerrada,
      vigente_desde: null,
      vigente_ate: null,
      identificadores: [{ tipo: 'isin', valor: isin }],
    });
    expect(classIsin({ classes: [cls('BR1'), cls('BR2', true)] }, null)).toBe('BR1');
    expect(classIsin({ classes: [cls('BR1'), cls('BR2')] }, null)).toBeNull();
    expect(classIsin({ classes: [cls('BR1'), cls('BR2')] }, 'BR2')).toBe('BR2');
  });
});
