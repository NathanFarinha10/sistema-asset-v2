import { describe, expect, it } from 'vitest';

import type { ClassSummary } from '../../schemas/liabilities.schemas';
import {
  buildAnnulReason,
  buildMovementBody,
  coverageChip,
  formatPct,
  formatShares,
  initialMovementForm,
  isEmptyClass,
  parseDecimal,
  parseTab,
  personHref,
  sortClasses,
  suggestedQuota,
} from '../../utils/liabilities';

const TODAY = '2026-11-13';

function summary(change: Partial<ClassSummary>): ClassSummary {
  return {
    classe_id: 'c1',
    classe: 'Sênior',
    fundo_id: 'f1',
    fundo: 'Fundo A',
    carteira: { data: '2026-11-12', fonte: 'xml_anbima', cotas: 1000, cota: 1, pl: 1000 },
    cotistas_com_papel: 1,
    cotistas_com_posicao: 1,
    cotas_lancadas: 585,
    cobertura_pct: 58.5,
    cadastro_completo: true,
    maior_pct: 58.5,
    top5_pct: 58.5,
    hhi: 0.342,
    movimentacoes: 3,
    ...change,
  };
}

describe('parseTab', () => {
  it('lê a aba da URL e cai em classes', () => {
    expect(parseTab('fila')).toBe('fila');
    expect(parseTab('classes')).toBe('classes');
    expect(parseTab('outra')).toBe('classes');
    expect(parseTab(null)).toBe('classes');
  });
});

describe('formatação', () => {
  it('mostra percentual pequeno com 2 casas', () => {
    expect(formatPct(0.0106)).toBe('0,01%');
    expect(formatPct(null)).toBe('—');
  });

  it('mostra cotas com até 6 casas, sem zeros à direita', () => {
    expect(formatShares(585)).toBe('585');
    expect(formatShares(1.234567891)).toBe('1,234568');
  });
});

describe('sortClasses', () => {
  it('põe as classes com cotista primeiro, depois por fundo', () => {
    const rows = sortClasses([
      summary({ classe_id: 'a', fundo: 'Fundo B', cotistas_com_papel: 0, movimentacoes: 0 }),
      summary({ classe_id: 'b', fundo: 'Fundo Z' }),
      summary({ classe_id: 'c', fundo: 'Fundo A' }),
    ]);
    expect(rows.map((row) => row.classe_id)).toEqual(['c', 'b', 'a']);
  });

  it('reconhece a classe sem cotista nem movimentação', () => {
    expect(isEmptyClass(summary({ cotistas_com_papel: 0, movimentacoes: 0 }))).toBe(true);
    expect(isEmptyClass(summary({}))).toBe(false);
  });
});

describe('coverageChip', () => {
  it('diz "sem carteira" quando não há carteira', () => {
    expect(coverageChip(summary({ carteira: null }))?.label).toBe('sem carteira');
  });

  it('marca cadastro parcial quando há carteira e o cadastro não está completo', () => {
    expect(coverageChip(summary({ cadastro_completo: false }))?.label).toBe('cadastro parcial');
  });

  it('não marca nada quando o cadastro está completo', () => {
    expect(coverageChip(summary({}))).toBeNull();
  });
});

describe('parseDecimal e sugestão de cota', () => {
  it('lê pt-BR e ponto', () => {
    expect(parseDecimal('1.234,56')).toBe(1234.56);
    expect(parseDecimal('20.5')).toBe(20.5);
    expect(parseDecimal('')).toBeNull();
  });

  it('sugere valor ÷ cotas só com os dois preenchidos', () => {
    expect(suggestedQuota('100', '250')).toBe(2.5);
    expect(suggestedQuota('', '250')).toBeNull();
    expect(suggestedQuota('0', '250')).toBeNull();
  });
});

describe('buildMovementBody', () => {
  const filled = {
    ...initialMovementForm('c1', TODAY),
    roleId: 'p1',
    shares: '10,5',
    value: '1.050,00',
  };

  it('monta o corpo sem os opcionais vazios', () => {
    const built = buildMovementBody(filled, TODAY);
    expect(built).toEqual({
      ok: true,
      body: {
        papel_id: 'p1',
        tipo: 'aplicacao',
        data_de_cotizacao: TODAY,
        cotas: 10.5,
        valor: 1050,
      },
    });
  });

  it('leva liquidação, cota e observação quando digitadas', () => {
    const built = buildMovementBody(
      { ...filled, settlement: '2026-11-14', quota: '100', note: ' ajuste ' },
      TODAY
    );
    expect(built.ok && built.body).toMatchObject({
      data_de_liquidacao: '2026-11-14',
      cota: 100,
      observacao: 'ajuste',
    });
  });

  it('recusa cotista não escolhido', () => {
    const built = buildMovementBody({ ...filled, roleId: '' }, TODAY);
    expect(built).toEqual({ ok: false, message: 'Escolha o cotista.' });
  });

  it('recusa cotização futura', () => {
    const built = buildMovementBody({ ...filled, quotation: '2026-12-01' }, TODAY);
    expect(built.ok).toBe(false);
  });

  it('recusa cotas que não são número', () => {
    expect(buildMovementBody({ ...filled, shares: 'abc' }, TODAY).ok).toBe(false);
    expect(buildMovementBody({ ...filled, shares: '' }, TODAY).ok).toBe(false);
  });
});

describe('buildAnnulReason', () => {
  it('exige ao menos 5 caracteres', () => {
    expect(buildAnnulReason('erro').ok).toBe(false);
    expect(buildAnnulReason('  lançado errado ')).toEqual({ ok: true, reason: 'lançado errado' });
  });
});

describe('personHref', () => {
  it('abre a pessoa pelo parâmetro ?pessoa=', () => {
    expect(personHref('abc')).toBe('/cadastro/pessoas?pessoa=abc');
  });
});
