import { describe, expect, it } from 'vitest';

import { ReportDocument, type Column } from '../../pdf/reportDocument';

const meta = {
  title: 'Relatório Gerencial',
  subject: 'Fundo de Teste · Classe Única',
  referenceDate: '08/12/2026',
  generatedAt: new Date('2026-12-15T17:30:00.000Z'),
  version: 'teste 1.0.0',
};

const cover = {
  label: 'Gestão de fundos',
  title: 'Relatório Gerencial',
  subtitle: 'Fundo de Teste',
  reference: 'Posição de 08/12/2026',
  details: [
    { label: 'CNPJ', value: '12.345.678/0001-90' },
    { label: 'Classe', value: 'Classe Única' },
    { label: 'Data-base', value: '08/12/2026' },
  ],
};

/** Quantas páginas o arquivo tem (cada página é um objeto `/Type /Page`, e `/Pages` é o índice). */
const pageCount = (pdf: Buffer) =>
  (pdf.toString('latin1').match(/\/Type \/Page(?!s)/g) ?? []).length;

const manyRows = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `Ativo ${i + 1}`, value: 1000 + i }));

type Row = { name: string; value: number };

const columns: Column<Row>[] = [
  { title: 'Ativo', value: (r) => r.name },
  { title: 'Valor', value: (r) => String(r.value), width: 90, align: 'right' },
];

describe('ReportDocument', () => {
  it('gera um PDF válido, com a capa e uma página de miolo', async () => {
    const doc = new ReportDocument(meta);
    doc.cover(cover);
    doc.section('Resumo', { seal: 'oficial', note: 'Uma nota.' });
    doc.kpis([
      { label: 'PL', value: 'R$ 1,00' },
      { label: 'Cota', value: '1,000000', tone: 'negative' },
    ]);
    const pdf = await doc.finish();
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.subarray(-6).toString()).toContain('%%EOF');
    expect(pageCount(pdf)).toBe(2);
  });

  it('funciona sem capa', async () => {
    const doc = new ReportDocument(meta);
    doc.section('Só o miolo');
    doc.note('Sem capa.');
    const pdf = await doc.finish();
    expect(pageCount(pdf)).toBe(1);
  });

  it('vira a página quando a tabela não cabe, e repete o cabeçalho', async () => {
    const small = new ReportDocument(meta);
    small.section('Poucas linhas');
    small.table({ columns, rows: manyRows(5) });
    const few = pageCount(await small.finish());

    const big = new ReportDocument(meta);
    big.section('Muitas linhas');
    big.table({ columns, rows: manyRows(200), totals: ['Total', '999'] });
    const many = pageCount(await big.finish());

    expect(few).toBe(1);
    expect(many).toBeGreaterThan(3);
  });

  it('tabela vazia mostra o texto de vazio e não quebra', async () => {
    const doc = new ReportDocument(meta);
    doc.section('Vazia');
    doc.table({ columns, rows: [], emptyText: 'Nada por aqui.' });
    const pdf = await doc.finish();
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('aceita todos os blocos juntos (destaque, campos, nota) e o modo confidencial', async () => {
    const doc = new ReportDocument({ ...meta, confidential: true });
    doc.cover(cover);
    doc.section('Tudo');
    doc.highlight('Um aviso.', { tone: 'warning', title: 'Atenção' });
    doc.highlight('Outro aviso, sem título.');
    doc.fields(
      [
        { label: 'A', value: '1' },
        { label: 'B', value: '2' },
        { label: 'C', value: '3' },
      ],
      3,
    );
    doc.kpis(Array.from({ length: 6 }, (_, i) => ({ label: `K${i}`, value: 'R$ 123.456.789,12' })));
    doc.space(10);
    doc.note('Rodapé.');
    const pdf = await doc.finish();
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(2);
  });

  it('o mesmo conteúdo gera o mesmo número de páginas (o relatório é reproduzível)', async () => {
    const build = async () => {
      const doc = new ReportDocument(meta);
      doc.cover(cover);
      doc.section('Linhas');
      doc.table({ columns, rows: manyRows(80) });
      return pageCount(await doc.finish());
    };
    expect(await build()).toBe(await build());
  });
});
