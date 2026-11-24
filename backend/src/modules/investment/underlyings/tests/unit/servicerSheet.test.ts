import { describe, expect, it } from 'vitest';

import {
  checkMapping,
  convertRows,
  headersSignature,
  missingRequired,
  normalizeHeader,
  parseCsv,
  parseSheetDate,
  parseSheetNumber,
  SERVICER_FIELDS,
  suggestMapping,
  tabulate,
  templateCsv,
} from '../../utils/servicerSheet';

/** Portado de `tests/cci-planilha.test.ts` do sistema anterior (pacote gestao-de-ccis). */
const close = (value: number | null, expected: number, tolerance = 1e-9) =>
  expect(Math.abs((value as number) - expected)).toBeLessThanOrEqual(tolerance);

describe('normalização de cabeçalho', () => {
  it('tira acento, espaço e pontuação', () => {
    expect(normalizeHeader('Mutuário')).toBe('mutuario');
    expect(normalizeHeader('  DIAS  DE  ATRASO ')).toBe('diasdeatraso');
  });

  it('a letra de uma unidade sobrevive, e é por isso que o casamento usa inclusão', () => {
    // "(R$)" perde o cifrão mas mantém o "r": o cabeçalho normalizado não fica idêntico à pista.
    expect(normalizeHeader('Saldo Devedor (R$)')).toBe('saldodevedorr');
    expect(normalizeHeader('Saldo Devedor (R$)')).toContain('saldodevedor');
  });
});

describe('número da planilha', () => {
  it('formato brasileiro com decimais', () => {
    close(parseSheetNumber('1.234.567,89'), 1234567.89);
    close(parseSheetNumber('R$ 2.854.021,31'), 2854021.31);
    close(parseSheetNumber('19,43%'), 19.43);
  });

  it('milhar brasileiro sem decimais não vira fração', () => {
    // "1.495" é mil quatrocentos e noventa e cinco dias de atraso, não 1,495.
    close(parseSheetNumber('1.495'), 1495);
    close(parseSheetNumber('2.201'), 2201);
  });

  it('formato americano', () => {
    close(parseSheetNumber('1,234,567.89'), 1234567.89);
    close(parseSheetNumber('1234.56'), 1234.56);
  });

  it('número puro passa direto', () => {
    close(parseSheetNumber(2854021.31), 2854021.31);
    close(parseSheetNumber(0), 0);
  });

  it('vazio e lixo viram nulo', () => {
    expect(parseSheetNumber('')).toBeNull();
    expect(parseSheetNumber('-')).toBeNull();
    expect(parseSheetNumber('n/d')).toBeNull();
    expect(parseSheetNumber(null)).toBeNull();
  });
});

describe('data da planilha', () => {
  it('ISO e brasileiro', () => {
    expect(parseSheetDate('2026-07-31')).toBe('2026-07-31');
    expect(parseSheetDate('31/07/2026')).toBe('2026-07-31');
    expect(parseSheetDate('31/07/26')).toBe('2026-07-31');
  });

  it('serial do Excel', () => {
    expect(parseSheetDate(45000)).toBe('2023-03-15');
  });

  it('número fora da faixa de datas não é lido como data', () => {
    // Um saldo de 1.500.000 na coluna errada não pode virar uma data.
    expect(parseSheetDate(1500000)).toBeNull();
    expect(parseSheetDate(12)).toBeNull();
  });

  it('texto que não é data vira nulo', () => {
    expect(parseSheetDate('mai/22')).toBeNull();
    expect(parseSheetDate('')).toBeNull();
  });
});

describe('leitura de CSV', () => {
  it('detecta ponto e vírgula, que é o que o Excel brasileiro gera', () => {
    expect(parseCsv('a;b;c\n1;2;3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('com vírgula decimal, o separador continua sendo o ponto e vírgula', () => {
    // Tomar a vírgula como separador partiria "1234,56" em duas colunas.
    expect(parseCsv('saldo;taxa\n1234,56;13,5')[1]).toEqual(['1234,56', '13,5']);
  });

  it('respeita aspas e aspas escapadas', () => {
    expect(parseCsv('nome;obs\n"Silva; Cia";"disse ""ok"""')[1]).toEqual([
      'Silva; Cia',
      'disse "ok"',
    ]);
  });

  it('ignora linha em branco e aceita CRLF', () => {
    expect(parseCsv('a;b\r\n1;2\r\n\r\n3;4\r\n')).toHaveLength(3);
  });

  it('tira o BOM', () => {
    expect(parseCsv('﻿a;b\n1;2')[0][0]).toBe('a');
  });
});

describe('tabulação', () => {
  it('o cabeçalho é a primeira linha com 2+ células', () => {
    // Planilha de servicer abre com título e data-base em linhas soltas.
    const result = tabulate([
      ['Relatório de carteira'],
      [''],
      ['codigo', 'saldo'],
      ['CCI-1', '100'],
    ]);
    expect(result.headers).toEqual(['codigo', 'saldo']);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].codigo).toBe('CCI-1');
  });

  it('cabeçalho repetido ganha sufixo em vez de sobrescrever', () => {
    const result = tabulate([
      ['valor', 'valor'],
      ['1', '2'],
    ]);
    expect(result.headers).toEqual(['valor', 'valor (2)']);
    expect(result.rows[0]['valor']).toBe('1');
    expect(result.rows[0]['valor (2)']).toBe('2');
  });

  it('coluna sem nome recebe um', () => {
    expect(
      tabulate([
        ['a', '', 'c'],
        ['1', '2', '3'],
      ]).headers,
    ).toEqual(['a', 'coluna_2', 'c']);
  });

  it('arquivo sem cabeçalho devolve vazio', () => {
    expect(tabulate([['só uma célula']])).toEqual({ headers: [], rows: [] });
  });

  it('a assinatura das colunas ignora acento, caixa e pontuação', () => {
    expect(headersSignature(['Código Servicer', 'Saldo Devedor (R$)'])).toBe(
      'codigoservicer|saldodevedorr',
    );
  });
});

describe('sugestão de mapeamento', () => {
  it('casa os cabeçalhos do arquivo padrão da servicer', () => {
    const headers = [
      'codigo_servicer',
      'veiculo',
      'mutuario',
      'saldo_devedor',
      'valor_inadimplente',
      'dias_atraso',
      'parcelas_pagas',
      'parcelas_total',
      'behavior_30',
      'behavior_60',
      'behavior_90',
      'taxa',
      'indexador',
      'duration',
      'vencimento',
      'emissao',
      'valor_emissao',
      'data_base',
    ];
    const mapping = suggestMapping(headers);
    expect(mapping.code).toBe('codigo_servicer');
    expect(mapping.debtor).toBe('mutuario');
    expect(mapping.balance).toBe('saldo_devedor');
    expect(mapping.daysPastDue).toBe('dias_atraso');
    expect(mapping.behavior30).toBe('behavior_30');
    expect(mapping.dataBase).toBe('data_base');
    expect(missingRequired(mapping)).toEqual([]);
  });

  it('"devedor" não rouba a coluna "saldo devedor"', () => {
    // É o motivo de a primeira passada exigir cabeçalho idêntico: por inclusão, "devedor" casaria
    // com "Saldo Devedor" e o nome do sacado viraria o saldo.
    const mapping = suggestMapping(['Saldo Devedor', 'Devedor', 'Código']);
    expect(mapping.balance).toBe('Saldo Devedor');
    expect(mapping.debtor).toBe('Devedor');
  });

  it('uma coluna alimenta um campo só', () => {
    const used = Object.values(suggestMapping(['codigo', 'saldo']));
    expect(new Set(used).size).toBe(used.length);
  });

  it('acusa o que falta quando o obrigatório não aparece', () => {
    expect(missingRequired(suggestMapping(['coluna estranha', 'outra'])).length).toBeGreaterThan(0);
  });

  it('aceita cabeçalho com acento e maiúscula', () => {
    const mapping = suggestMapping(['Código Servicer', 'Saldo Devedor (R$)', 'Mutuário']);
    expect(mapping.code).toBe('Código Servicer');
    expect(mapping.balance).toBe('Saldo Devedor (R$)');
    expect(mapping.debtor).toBe('Mutuário');
  });

  it('achar coluna pelo nome, nunca pela posição: a ordem das colunas não muda o mapeamento', () => {
    const a = suggestMapping(['codigo', 'saldo_devedor', 'veiculo']);
    const b = suggestMapping(['veiculo', 'saldo_devedor', 'codigo']);
    expect(a).toEqual(b);
  });
});

describe('conferência do mapeamento confirmado', () => {
  const headers = ['cod', 'sd', 've'];

  it('aceita um mapeamento completo e coerente com o arquivo', () => {
    expect(checkMapping({ code: 'cod', balance: 'sd', vehicle: 've' }, headers)).toEqual({
      ok: true,
    });
  });

  it('recusa coluna que não existe no arquivo', () => {
    const result = checkMapping({ code: 'cod', balance: 'saldo' }, headers);
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toMatch(/"saldo" não existe/);
  });

  it('recusa uma coluna alimentando dois campos', () => {
    const result = checkMapping({ code: 'cod', balance: 'cod' }, headers);
    expect(result.ok === false && result.reason).toMatch(/dois campos/);
  });

  it('recusa quando falta um obrigatório e diz qual', () => {
    const result = checkMapping({ code: 'cod' }, headers);
    expect(result.ok === false && result.reason).toMatch(/Saldo devedor/);
  });
});

describe('conversão das linhas', () => {
  const mapping = {
    code: 'cod',
    balance: 'sd',
    daysPastDue: 'dias',
    behavior30: 'b30',
    behavior60: 'b60',
    behavior90: 'b90',
    rate: 'tx',
    dataBase: 'db',
  };

  it('aplica o mapeamento e converte os tipos', () => {
    const {
      rows: [row],
    } = convertRows(
      [{ cod: 'A-1', sd: '1.234,56', dias: '1.495', tx: '13,50', db: '31/07/2026' }],
      mapping,
    );
    expect(row.code).toBe('A-1');
    close(row.balance, 1234.56);
    expect(row.daysPastDue).toBe(1495);
    close(row.rate, 13.5);
    expect(row.dataBase).toBe('2026-07-31');
  });

  it('behavior vira trio quando ao menos uma coluna veio', () => {
    const { rows } = convertRows([{ cod: 'A', sd: '1', b30: '2', b60: '', b90: '1' }], mapping);
    expect(rows[0].behavior).toEqual([2, 0, 1]);
  });

  it('sem nenhuma coluna de behavior, o trio é nulo e não [0,0,0]', () => {
    // Três zeros diriam que o histórico foi apurado e está limpo.
    expect(convertRows([{ cod: 'A', sd: '1' }], mapping).rows[0].behavior).toBeNull();
  });

  it('linha sem código é descartada e contada', () => {
    const result = convertRows(
      [
        { cod: '', sd: '1' },
        { cod: 'A', sd: '2' },
      ],
      mapping,
    );
    expect(result.rows).toHaveLength(1);
    expect(result.withoutCode).toBe(1);
  });

  it('a linha do arquivo acompanha a CCI, para o achado dizer onde olhar', () => {
    const { rows } = convertRows(
      [
        { cod: 'A', sd: '1' },
        { cod: 'B', sd: '2' },
      ],
      mapping,
    );
    expect(rows.map((r) => r.line)).toEqual([1, 2]);
  });

  it('veículo padrão preenche quem veio sem', () => {
    const { rows } = convertRows([{ cod: 'A', sd: '1' }], mapping, { defaultVehicle: 'FIDC X' });
    expect(rows[0].vehicle).toBe('FIDC X');
  });

  it('a data-base da linha vence a informada no envio', () => {
    const { rows } = convertRows([{ cod: 'A', sd: '1', db: '30/06/2026' }], mapping, {
      dataBase: '2026-07-31',
    });
    expect(rows[0].dataBase).toBe('2026-06-30');
  });

  it('campo vazio é nulo, nunca zero (regra de dado 3)', () => {
    const { rows } = convertRows([{ cod: 'A', sd: '1', dias: '' }], mapping);
    expect(rows[0].daysPastDue).toBeNull();
  });
});

describe('modelo CSV', () => {
  it('é lido de volta pelo próprio mapeamento', () => {
    // Se o modelo que entregamos não passasse na nossa detecção, ele estaria ensinando um formato
    // que o sistema recusa.
    const { headers, rows } = tabulate(parseCsv(templateCsv()));
    const mapping = suggestMapping(headers);
    expect(missingRequired(mapping)).toEqual([]);
    expect(checkMapping(mapping, headers)).toEqual({ ok: true });
    const {
      rows: [row],
    } = convertRows(rows, mapping);
    expect(row.code).toBe('CCI-EXEMPLO-001');
    expect(row.ifCode).toBe('22G0893940');
    close(row.balance, 1234567.89);
    expect(row.dataBase).toBe('2026-07-31');
    expect(row.behavior).toEqual([0, 0, 0]);
  });

  it('o modelo mapeia todos os campos que a ingestão entende', () => {
    const { headers } = tabulate(parseCsv(templateCsv()));
    const mapping = suggestMapping(headers);
    expect(Object.keys(mapping).sort()).toEqual(SERVICER_FIELDS.map((f) => f.key).sort());
  });
});
