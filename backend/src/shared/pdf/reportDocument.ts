import PDFDocument from 'pdfkit';
import { fontBuffers } from './fonts';
import { formatDateTime } from './format';
import { LOGO_WHITE_PNG_BASE64 } from './logo';
import {
  COLORS,
  FONT,
  PAGE,
  SEALS,
  TONE_BACKGROUNDS,
  TONE_COLORS,
  TYPE,
  type Seal,
  type Tone,
} from './theme';

/** O que o documento sabe de si mesmo: vai para o rodapé e para as propriedades do arquivo. */
export interface ReportMeta {
  /** O nome curto do documento, no rodapé e na faixa das páginas ("Relatório Gerencial"). */
  title: string;
  /** O que identifica o objeto do relatório no rodapé (o fundo e a subclasse). */
  subject: string;
  /** A data-base dos números. */
  referenceDate: string;
  generatedAt: Date;
  /** A versão do documento e dos motores que o geraram, para reabrir igual. */
  version: string;
  confidential?: boolean;
}

export interface CoverInput {
  /** A etiqueta da área, em caixa alta pequena ("Gestão de fundos"). */
  label: string;
  title: string;
  subtitle: string;
  reference: string;
  details: { label: string; value: string }[];
}

export interface Kpi {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
}

export interface Column<T> {
  title: string;
  value: (row: T) => string;
  /** Largura em pontos; sem ela, divide o que sobra. */
  width?: number;
  align?: 'left' | 'right' | 'center';
  bold?: boolean;
  tone?: (row: T) => Tone;
}

export interface TableInput<T> {
  columns: Column<T>[];
  rows: T[];
  /** Uma linha de totais: um texto por coluna (nulo deixa vazio). */
  totals?: (string | null)[];
  emptyText?: string;
}

const CONTENT_WIDTH = PAGE.width - PAGE.marginX * 2;
const CELL_PAD_X = 5;
const CELL_PAD_Y = 4;

/** Algarismos tabulares: o número alinha na coluna. */
const NUMERIC = { features: ['tnum' as const] };

/**
 * O documento em PDF da Highpar: capa, faixa e rodapé de todas as páginas, seção, bloco de números,
 * tabela e aviso. Só desenha o que recebe: quem monta o relatório lê os resultados dos motores e
 * nunca conta aqui dentro (ADR 0008).
 */
export class ReportDocument {
  private readonly doc: PDFKit.PDFDocument;
  private readonly chunks: Buffer[] = [];
  private onCover = false;
  private hasCover = false;

  constructor(private readonly meta: ReportMeta) {
    this.doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: PAGE.marginTop,
        bottom: PAGE.marginBottom,
        left: PAGE.marginX,
        right: PAGE.marginX,
      },
      autoFirstPage: false,
      bufferPages: true,
      info: {
        Title: `${meta.title} — ${meta.subject}`,
        Author: 'Highpar',
        Producer: 'Plataforma de Investimentos Highpar',
        Creator: 'Plataforma de Investimentos Highpar',
        Subject: `Data-base ${meta.referenceDate}`,
        Keywords: meta.version,
        CreationDate: meta.generatedAt,
      },
    });
    for (const [name, buffer] of Object.entries(fontBuffers())) {
      this.doc.registerFont(name, buffer);
    }
    this.doc.on('data', (chunk: Buffer) => this.chunks.push(chunk));
    this.doc.on('pageAdded', () => {
      if (!this.onCover) this.drawBand();
    });
  }

  /* ------------------------------------- páginas ------------------------------------- */

  /** A capa cheia em azul: logo, etiqueta, título, o quadro de dados e a data da geração. */
  cover(input: CoverInput): void {
    const d = this.doc;
    this.onCover = true;
    this.hasCover = true;
    d.addPage();
    // A capa escreve até a borda de baixo: sem margem, o texto não abre página nova.
    d.page.margins.bottom = 0;
    d.rect(0, 0, PAGE.width, PAGE.height).fill(COLORS.primary);
    d.rect(0, PAGE.height - 10, PAGE.width, 10).fill(COLORS.gold);
    d.image(Buffer.from(LOGO_WHITE_PNG_BASE64, 'base64'), PAGE.marginX, 56, { width: 150 });

    d.fillColor(COLORS.sunset)
      .font(FONT.semibold)
      .fontSize(TYPE.microCap + 1.5);
    d.text(input.label.toUpperCase(), PAGE.marginX, 270, {
      characterSpacing: 1.6,
      width: CONTENT_WIDTH,
    });
    d.rect(PAGE.marginX, 290, 34, 2).fill(COLORS.gold);

    d.fillColor('#ffffff').font(FONT.document).fontSize(TYPE.documentTitle);
    d.text(input.title, PAGE.marginX, 306, { width: CONTENT_WIDTH, lineGap: 2 });
    d.fillColor('#ffffff').font(FONT.light).fontSize(TYPE.coverSubtitle);
    d.text(input.subtitle, PAGE.marginX, d.y + 8, { width: CONTENT_WIDTH });
    d.fillColor(COLORS.sunset).font(FONT.medium).fontSize(10.5);
    d.text(input.reference, PAGE.marginX, d.y + 10, { width: CONTENT_WIDTH });

    // O quadro de dados, em duas colunas, no pé da capa.
    const rows = Math.ceil(input.details.length / 2);
    const rowHeight = 38;
    const top = PAGE.height - 120 - rows * rowHeight;
    d.moveTo(PAGE.marginX, top - 14)
      .lineTo(PAGE.width - PAGE.marginX, top - 14)
      .lineWidth(0.5)
      .strokeColor(COLORS.primarySubdued)
      .stroke();
    const colWidth = CONTENT_WIDTH / 2;
    input.details.forEach((item, i) => {
      const x = PAGE.marginX + (i % 2) * colWidth;
      const y = top + Math.floor(i / 2) * rowHeight;
      d.fillColor(COLORS.sunset).font(FONT.semibold).fontSize(TYPE.microCap);
      d.text(item.label.toUpperCase(), x, y, { characterSpacing: 1, width: colWidth - 12 });
      d.fillColor('#ffffff').font(FONT.regular).fontSize(10.5);
      d.text(item.value, x, y + 11, { width: colWidth - 12, ...NUMERIC });
    });

    d.fillColor(COLORS.primarySubdued).font(FONT.regular).fontSize(TYPE.caption);
    d.text(
      `Gerado em ${formatDateTime(this.meta.generatedAt)} · ${this.meta.version}`,
      PAGE.marginX,
      PAGE.height - 56,
      { width: CONTENT_WIDTH, lineBreak: false },
    );
    if (this.meta.confidential) {
      d.fillColor(COLORS.sunset).font(FONT.semibold).fontSize(TYPE.microCap);
      d.text('CONFIDENCIAL', PAGE.marginX, PAGE.height - 56, {
        width: CONTENT_WIDTH,
        align: 'right',
        characterSpacing: 1.4,
        lineBreak: false,
      });
    }
    this.onCover = false;
    this.doc.addPage();
  }

  /** A faixa azul do topo das páginas de miolo. */
  private drawBand(): void {
    const d = this.doc;
    d.save();
    d.rect(0, 0, PAGE.width, PAGE.bandHeight).fill(COLORS.primary);
    d.image(Buffer.from(LOGO_WHITE_PNG_BASE64, 'base64'), PAGE.marginX, 9, { height: 12 });
    d.fillColor(COLORS.primarySubdued).font(FONT.medium).fontSize(TYPE.caption);
    d.text(this.meta.title, PAGE.marginX, 11, {
      width: CONTENT_WIDTH,
      align: 'right',
      lineBreak: false,
    });
    d.restore();
    d.x = PAGE.marginX;
    d.y = PAGE.marginTop;
  }

  /** Abre a primeira página de miolo se ainda não existe (relatório sem capa). */
  private ensurePage(): void {
    if (this.doc.bufferedPageRange().count === 0) this.doc.addPage();
  }

  /** Garante `height` pontos livres; senão, vira a página. */
  private ensureSpace(height: number): void {
    this.ensurePage();
    if (this.doc.y + height > PAGE.height - PAGE.marginBottom) this.doc.addPage();
  }

  /* ------------------------------------- blocos ------------------------------------- */

  /** O título de uma seção, com o filete dourado, a nota opcional e o selo do estado do dado. */
  section(title: string, options: { note?: string; seal?: Seal } = {}): void {
    const d = this.doc;
    this.ensureSpace(60);
    d.y += 12;
    const top = d.y;
    d.rect(PAGE.marginX, top, 18, 2).fill(COLORS.gold);
    d.fillColor(COLORS.primary).font(FONT.medium).fontSize(TYPE.section);
    d.text(title, PAGE.marginX, top + 7, { width: CONTENT_WIDTH - 80, lineBreak: true });
    if (options.seal) this.drawSeal(options.seal, top + 6);
    if (options.note) {
      d.fillColor(COLORS.inkMute)
        .font(FONT.regular)
        .fontSize(TYPE.caption + 0.5);
      d.text(options.note, PAGE.marginX, d.y + 3, { width: CONTENT_WIDTH, lineGap: 1.5 });
    }
    d.y += 9;
  }

  private drawSeal(seal: Seal, y: number): void {
    const d = this.doc;
    const { label, ink, background } = SEALS[seal];
    d.font(FONT.semibold).fontSize(TYPE.microCap);
    const width = d.widthOfString(label.toUpperCase(), { characterSpacing: 0.8 }) + 14;
    const x = PAGE.width - PAGE.marginX - width;
    d.roundedRect(x, y, width, 14, 7).fill(background);
    d.fillColor(ink).text(label.toUpperCase(), x, y + 4, {
      width,
      align: 'center',
      characterSpacing: 0.8,
      lineBreak: false,
    });
  }

  /** Números de destaque lado a lado (até quatro por linha). */
  kpis(items: Kpi[]): void {
    const d = this.doc;
    const perRow = Math.min(items.length, 4);
    if (perRow === 0) return;
    const gap = 10;
    const width = (CONTENT_WIDTH - gap * (perRow - 1)) / perRow;
    const height = 58;
    for (let start = 0; start < items.length; start += perRow) {
      this.ensureSpace(height + 8);
      const top = d.y;
      items.slice(start, start + perRow).forEach((item, i) => {
        const x = PAGE.marginX + i * (width + gap);
        d.roundedRect(x, top, width, height, 6).fill(COLORS.canvasSoft);
        d.rect(x, top + 10, 2, height - 20).fill(COLORS.gold);
        d.fillColor(COLORS.inkMute).font(FONT.semibold).fontSize(TYPE.microCap);
        d.text(item.label.toUpperCase(), x + 12, top + 10, {
          width: width - 20,
          characterSpacing: 0.8,
          lineBreak: false,
        });
        // O número cabe na caixa: encolhe a fonte até caber (mínimo de 10 pt).
        let size: number = TYPE.figure;
        d.font(FONT.light).fontSize(size);
        while (size > 10 && d.widthOfString(item.value, NUMERIC) > width - 20) {
          size -= 0.5;
          d.fontSize(size);
        }
        d.fillColor(TONE_COLORS[item.tone ?? 'neutral']);
        d.text(item.value, x + 12, top + 24 + (TYPE.figure - size) / 2, {
          width: width - 20,
          lineBreak: false,
          ...NUMERIC,
        });
        if (item.hint) {
          d.fillColor(COLORS.inkMute).font(FONT.regular).fontSize(TYPE.caption);
          d.text(item.hint, x + 12, top + 45, { width: width - 20, lineBreak: false });
        }
      });
      d.y = top + height + 8;
    }
  }

  /** Pares rótulo e valor em colunas (a ficha). */
  fields(items: { label: string; value: string }[], columns = 2): void {
    const d = this.doc;
    const gap = 14;
    const width = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
    const rowHeight = 27;
    for (let start = 0; start < items.length; start += columns) {
      this.ensureSpace(rowHeight);
      const top = d.y;
      items.slice(start, start + columns).forEach((item, i) => {
        const x = PAGE.marginX + i * (width + gap);
        d.fillColor(COLORS.inkMute).font(FONT.semibold).fontSize(TYPE.microCap);
        d.text(item.label.toUpperCase(), x, top, {
          width,
          characterSpacing: 0.8,
          lineBreak: false,
        });
        d.fillColor(COLORS.ink).font(FONT.regular).fontSize(TYPE.body);
        d.text(item.value, x, top + 10, { width, lineBreak: false, ...NUMERIC });
      });
      d.y = top + rowHeight;
    }
    d.y += 2;
  }

  /** Uma tabela com cabeçalho repetido a cada página, número à direita e totais. */
  table<T>(input: TableInput<T>): void {
    const d = this.doc;
    const { columns, rows, totals } = input;
    const fixed = columns.reduce((sum, c) => sum + (c.width ?? 0), 0);
    const flexCount = columns.filter((c) => c.width === undefined).length;
    const flexWidth = flexCount > 0 ? Math.max(40, (CONTENT_WIDTH - fixed) / flexCount) : 0;
    const widths = columns.map((c) => c.width ?? flexWidth);
    const xs: number[] = [];
    let acc = PAGE.marginX;
    for (const w of widths) {
      xs.push(acc);
      acc += w;
    }

    const cellOptions = (i: number, align?: 'left' | 'right' | 'center') => ({
      width: widths[i]! - CELL_PAD_X * 2,
      align: align ?? columns[i]!.align ?? 'left',
      ...NUMERIC,
    });

    // O cabeçalho cresce com o título que quebra em duas linhas.
    const headerHeight = () => {
      d.font(FONT.semibold).fontSize(TYPE.tableHead);
      return (
        Math.max(
          ...columns.map((c, i) =>
            d.heightOfString(c.title.toUpperCase(), { ...cellOptions(i), characterSpacing: 0.5 }),
          ),
        ) + 12
      );
    };
    const header = () => {
      const top = d.y;
      const h = headerHeight();
      d.rect(PAGE.marginX, top, CONTENT_WIDTH, h).fill(COLORS.primarySubdued);
      columns.forEach((c, i) => {
        d.fillColor(COLORS.primary).font(FONT.semibold).fontSize(TYPE.tableHead);
        d.text(c.title.toUpperCase(), xs[i]! + CELL_PAD_X, top + 6, {
          ...cellOptions(i),
          characterSpacing: 0.5,
        });
      });
      d.y = top + h;
    };

    const rowHeight = (cells: string[], bold: boolean[]) =>
      Math.max(
        ...cells.map((text, i) => {
          d.font(bold[i] ? FONT.semibold : FONT.regular).fontSize(TYPE.table);
          return d.heightOfString(text, cellOptions(i));
        }),
      ) +
      CELL_PAD_Y * 2;

    this.ensureSpace(19 + 24);
    if (rows.length === 0) {
      d.fillColor(COLORS.inkMute).font(FONT.regular).fontSize(TYPE.table);
      d.text(input.emptyText ?? 'Sem registros.', PAGE.marginX, d.y + 4, { width: CONTENT_WIDTH });
      d.y += 10;
      return;
    }
    header();

    const totalsCells = totals ? columns.map((_, i) => totals[i] ?? '') : null;
    const totalsHeight = totalsCells
      ? rowHeight(
          totalsCells,
          columns.map(() => true),
        )
      : 0;

    const drawRow = (cells: string[], row: T | null, isTotal: boolean, keepWith = 0) => {
      const bold = columns.map((c) => isTotal || c.bold === true);
      const h = rowHeight(cells, bold);
      // A última linha leva os totais junto: o total nunca fica sozinho numa página.
      if (d.y + h + keepWith > PAGE.height - PAGE.marginBottom) {
        d.addPage();
        header();
      }
      const top = d.y;
      if (isTotal) d.rect(PAGE.marginX, top, CONTENT_WIDTH, h).fill(COLORS.canvasSoft);
      cells.forEach((text, i) => {
        const tone = row && columns[i]!.tone ? columns[i]!.tone!(row) : 'neutral';
        d.fillColor(isTotal ? COLORS.primary : TONE_COLORS[tone])
          .font(bold[i] ? FONT.semibold : FONT.regular)
          .fontSize(TYPE.table);
        d.text(text, xs[i]! + CELL_PAD_X, top + CELL_PAD_Y, { ...cellOptions(i), lineBreak: true });
      });
      d.moveTo(PAGE.marginX, top + h)
        .lineTo(PAGE.width - PAGE.marginX, top + h)
        .lineWidth(isTotal ? 0.8 : 0.4)
        .strokeColor(isTotal ? COLORS.primary : COLORS.hairline)
        .stroke();
      d.y = top + h;
    };

    rows.forEach((row, index) => {
      const isLast = index === rows.length - 1;
      drawRow(
        columns.map((c) => c.value(row)),
        row,
        false,
        isLast ? totalsHeight : 0,
      );
    });
    if (totalsCells) drawRow(totalsCells, null, true);
    d.y += 6;
  }

  /** O aviso em destaque (veredito, quebra, o que o leitor não pode deixar de ver). */
  highlight(text: string, options: { tone?: Tone; title?: string } = {}): void {
    const d = this.doc;
    const tone = options.tone ?? 'neutral';
    const width = CONTENT_WIDTH - 24;
    d.font(FONT.regular).fontSize(TYPE.body);
    const textHeight = d.heightOfString(text, { width, lineGap: 1.5 });
    const titleHeight = options.title ? 14 : 0;
    const height = textHeight + titleHeight + 20;
    this.ensureSpace(height + 6);
    const top = d.y;
    d.roundedRect(PAGE.marginX, top, CONTENT_WIDTH, height, 6).fill(TONE_BACKGROUNDS[tone]);
    d.rect(PAGE.marginX, top, 3, height).fill(tone === 'neutral' ? COLORS.gold : TONE_COLORS[tone]);
    let y = top + 10;
    if (options.title) {
      d.fillColor(TONE_COLORS[tone] === COLORS.ink ? COLORS.primary : TONE_COLORS[tone])
        .font(FONT.semibold)
        .fontSize(TYPE.body);
      d.text(options.title, PAGE.marginX + 14, y, { width, lineBreak: false });
      y += titleHeight;
    }
    d.fillColor(COLORS.ink).font(FONT.regular).fontSize(TYPE.body);
    d.text(text, PAGE.marginX + 14, y, { width, lineGap: 1.5 });
    d.y = top + height + 8;
  }

  /** Uma nota de rodapé de seção ou de documento. */
  note(text: string): void {
    const d = this.doc;
    this.ensureSpace(30);
    d.fillColor(COLORS.inkMute)
      .font(FONT.regular)
      .fontSize(TYPE.caption + 0.5);
    d.text(text, PAGE.marginX, d.y + 2, { width: CONTENT_WIDTH, lineGap: 1.5 });
    d.y += 6;
  }

  space(points: number): void {
    this.doc.y += points;
  }

  /* ------------------------------------- fim ------------------------------------- */

  /** O rodapé de todas as páginas de miolo e o fechamento do arquivo. */
  async finish(): Promise<Buffer> {
    this.ensurePage();
    const d = this.doc;
    const { start, count } = d.bufferedPageRange();
    const first = this.hasCover ? start + 1 : start;
    for (let i = first; i < start + count; i++) {
      d.switchToPage(i);
      // Escrever na margem de baixo não pode abrir página nova.
      const bottom = d.page.margins.bottom;
      d.page.margins.bottom = 0;
      const y = PAGE.height - 38;
      d.moveTo(PAGE.marginX, y - 6)
        .lineTo(PAGE.width - PAGE.marginX, y - 6)
        .lineWidth(0.4)
        .strokeColor(COLORS.hairline)
        .stroke();
      d.fillColor(COLORS.inkMute).font(FONT.regular).fontSize(TYPE.caption);
      d.text(`${this.meta.subject} · data-base ${this.meta.referenceDate}`, PAGE.marginX, y, {
        width: CONTENT_WIDTH - 90,
        lineBreak: false,
        ellipsis: true,
      });
      d.text(`Página ${i + 1} de ${count}`, PAGE.marginX, y, {
        width: CONTENT_WIDTH,
        align: 'right',
        lineBreak: false,
      });
      if (this.meta.confidential) {
        d.fillColor(COLORS.overdue).font(FONT.semibold).fontSize(TYPE.microCap);
        d.text('CONFIDENCIAL', PAGE.marginX, y + 11, {
          width: CONTENT_WIDTH,
          align: 'right',
          characterSpacing: 1.2,
          lineBreak: false,
        });
      }
      d.page.margins.bottom = bottom;
    }
    return new Promise<Buffer>((resolve, reject) => {
      d.on('end', () => resolve(Buffer.concat(this.chunks)));
      d.on('error', reject);
      d.end();
    });
  }
}
