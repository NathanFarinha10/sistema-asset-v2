import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { AnbimaHeader } from '../../types/anbima.types';
import { makeCheck, reconcilePosition, tolerance } from '../../utils/anbima/checks';
import { normalizeLines } from '../../utils/anbima/normalize';
import { parseAnbimaFile } from '../../utils/anbima/parser';

import { xml, type XmlOptions } from './anbimaXml';

function reconcile(opts: XmlOptions) {
  const result = parseAnbimaFile(xml(opts));
  const fund = result.status === 'lido' ? result.funds[0].block : null;
  if (!fund) throw new Error('esperava o bloco do fundo');
  return reconcilePosition(fund.header, normalizeLines(fund.lines), fund.provisions);
}

const check = (r: ReturnType<typeof reconcile>, id: string) => r.checks.find((c) => c.id === id);
const base = { patliq: 1000, valorativos: 1000, cota: 2, quantidade: 500 };

describe('conferências do arquivo (pacote, regras 8 a 13)', () => {
  it('carteira consistente passa em todas', () => {
    const result = reconcile({ ...base, lines: [{ valor: 1000, op: 'C' }] });
    expect(result.reconciled).toBe(true);
    expect(result.checks.every((c) => c.ok)).toBe(true);
  });

  it('PL diferente de cota × quantidade reprova', () => {
    const result = reconcile({ ...base, cota: 3, lines: [{ valor: 1000, op: 'C' }] });
    expect(result.reconciled).toBe(false);
    expect(check(result, 'pl_cota')?.ok).toBe(false);
  });

  it('soma das linhas diferente dos ativos reprova', () => {
    const result = reconcile({ ...base, lines: [{ valor: 900, op: 'C' }] });
    expect(check(result, 'ativos_linhas')).toMatchObject({ ok: false, diff: -100 });
  });

  it('cotas em trânsito entram na identidade do PL: 1.050 = 1.000 + 80 − 30', () => {
    const result = reconcile({
      patliq: 1050,
      valorativos: 1000,
      cota: 2,
      quantidade: 525,
      emitir: 80,
      resgatar: 30,
      lines: [{ valor: 1000, op: 'C' }],
    });
    expect(check(result, 'pl_ativos')?.ok).toBe(true);
  });

  it('provisão que não bate com o a receber é aviso, não reprova', () => {
    const result = reconcile({
      ...base,
      lines: [{ valor: 1000, op: 'C' }],
      provisoes: [{ cod: '0001', credeb: 'C', valor: 999 }],
    });
    expect(check(result, 'receber_provisoes')).toMatchObject({ ok: false, severity: 'aviso' });
    expect(result.reconciled).toBe(true);
  });

  it('tolerância: R$ 1,00 ou 0,05% do esperado, o maior', () => {
    expect(tolerance(100)).toBe(1);
    expect(tolerance(10_000_000)).toBe(5000);
    expect(makeCheck('pl_cota', '', 10_000_000, 10_005_000).ok).toBe(true);
    expect(makeCheck('pl_cota', '', 10_000_000, 10_005_001).ok).toBe(false);
  });

  it('classe com os ativos do fundo inteiro não fecha sozinha (FII HIGH SUB, 04/05/2026)', () => {
    const header: AnbimaHeader = {
      isin: 'BR0E33CTF018',
      cnpj: '41778415000178',
      nome: 'FII HIGH SUB',
      dtposicao: '2026-05-04',
      nomeadm: null,
      cnpjadm: null,
      nomegestor: null,
      cnpjgestor: null,
      nomecustodiante: null,
      cnpjcustodiante: null,
      valorcota: 760.16923979,
      quantidade: 58851.009444,
      patliq: 44736727.11,
      valorativos: 135859533.36,
      valorreceber: 164.64,
      valorpagar: 226444.66,
      vlcotasemitir: null,
      vlcotasresgatar: null,
      codanbid: null,
      tipofundo: '1353',
    };
    const pl = check(reconcilePosition(header, [], []), 'pl_ativos');
    // A diferença é exatamente o PL da classe MZ no mesmo dia (Armadilha 1).
    expect(pl).toMatchObject({ ok: false, diff: 90896526.23 });
  });
});

/**
 * Gabarito: os 501 XMLs que o sistema anterior leu (pacote, seção 5). Os arquivos brutos não
 * existem; o que se confere aqui é que as conferências portadas, sobre os números do header
 * e a soma das linhas gravadas, dão o mesmo resultado que o sistema anterior deu.
 */
describe('gabarito dos 501 arquivos (exportação de 04/11/2026)', () => {
  const csv = readFileSync(
    resolve(
      __dirname,
      '../../../../../../../docs/migracao/pacotes/ingestao-xml-anbima/exportacao/xml-resumo.csv',
    ),
    'utf8',
  );
  const [head, ...body] = csv.trim().split(/\r?\n/);
  const columns = head.split(';');
  const rows = body.map((line) => {
    const values = line.split(';');
    return Object.fromEntries(columns.map((name, i) => [name, values[i]])) as Record<
      string,
      string
    >;
  });
  const n = (value: string) => Number(value);

  const recomputed = rows.map((row) => ({
    row,
    plCota: makeCheck('pl_cota', '', n(row.pl), n(row.cota) * n(row.quantidade)).ok,
    // A exportação não tem as cotas em trânsito (o sistema anterior não as guardou).
    plAtivos: makeCheck('pl_ativos', '', n(row.pl), n(row.ativos) + n(row.receber) - n(row.pagar))
      .ok,
    linhas: makeCheck('ativos_linhas', '', n(row.ativos), n(row.soma_linhas)).ok,
  }));

  it('são 501 arquivos, de 9 classes de 7 fundos', () => {
    expect(rows).toHaveLength(501);
    expect(new Set(rows.map((r) => `${r.fundo_cnpj}|${r.classe}`)).size).toBe(9);
    expect(new Set(rows.map((r) => r.fundo_cnpj)).size).toBe(7);
  });

  it('cada conferência portada dá o mesmo resultado que a exportação, arquivo a arquivo', () => {
    const diverging = recomputed.filter(
      ({ row, plCota, plAtivos, linhas }) =>
        String(plCota) !== row.pl_cota_fecha ||
        String(plAtivos) !== row.pl_fecha_sem_transito ||
        String(linhas) !== row.linhas_fecham,
    );
    expect(diverging.map(({ row }) => row.arquivo)).toEqual([]);
  });

  it('as falhas por classe são as do pacote', () => {
    const failures = (classe: string, key: 'plCota' | 'plAtivos' | 'linhas') =>
      recomputed.filter((r) => r.row.classe === classe && !r[key]).length;
    expect(recomputed.filter((r) => !r.plCota)).toHaveLength(0);
    expect(failures('BR0AB2CTF003', 'linhas')).toBe(19);
    expect(failures('BR0E33CTF018', 'plAtivos')).toBe(20);
    expect(failures('BRHGICCTF009', 'plAtivos')).toBe(19);
    expect(failures('BRDAMACTF007', 'plAtivos')).toBe(0);
  });

  it('sem as cotas em trânsito, o Xeque-Mate falha em 55 dias onde o sistema marcou 19 (Armadilha 7)', () => {
    const xequeMate = recomputed.filter((r) => r.row.classe === 'BR0AB2CTF003');
    expect(xequeMate.filter((r) => !r.plAtivos)).toHaveLength(55);
  });
});
