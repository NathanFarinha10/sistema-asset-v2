import { describe, expect, it } from 'vitest';

import {
  isRichTextEmpty,
  parseRichText,
  richTextToPlainText,
  serializeRichText,
  type RichTextDoc,
} from '@/shared/lib/richText';

const doc = (...content: RichTextDoc['content'] & unknown[]): string =>
  JSON.stringify({ type: 'doc', content });
const p = (text?: string) =>
  text === undefined
    ? { type: 'paragraph' }
    : { type: 'paragraph', content: [{ type: 'text', text }] };

describe('parseRichText', () => {
  it('vazio vira nulo', () => {
    expect(parseRichText(null)).toBeNull();
    expect(parseRichText(undefined)).toBeNull();
    expect(parseRichText('')).toBeNull();
    expect(parseRichText('  \n ')).toBeNull();
  });

  it('lê o JSON de documento', () => {
    const parsed = parseRichText(doc(p('Olá')));
    expect(parsed?.type).toBe('doc');
    expect(parsed?.content?.[0].type).toBe('paragraph');
  });

  it('texto simples vira um parágrafo por linha, e a linha em branco fica', () => {
    const parsed = parseRichText('Primeira\nSegunda\r\n\nQuarta\n');
    expect(parsed?.content).toEqual([p('Primeira'), p('Segunda'), p(), p('Quarta')]);
  });

  it('JSON que não é documento segue como texto simples', () => {
    expect(parseRichText('123')?.content).toEqual([p('123')]);
    expect(parseRichText('{"a":1}')?.content).toEqual([p('{"a":1}')]);
    expect(parseRichText('{quebrado')?.content).toEqual([p('{quebrado')]);
  });

  it('só mantém imagem embutida: a que vem de URL sai', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const parsed = parseRichText(
      doc(
        { type: 'image', attrs: { src: png } },
        { type: 'image', attrs: { src: 'https://exemplo.com/rastro.png' } },
        { type: 'image', attrs: { src: 'data:text/html;base64,PHNjcmlwdD4=' } }
      )
    );
    expect(parsed?.content).toEqual([{ type: 'image', attrs: { src: png } }]);
  });
});

describe('richTextToPlainText', () => {
  it('junta os blocos por quebra de linha', () => {
    expect(richTextToPlainText(doc(p('Um'), p('Dois')))).toBe('Um\nDois');
  });

  it('inclui as células, os itens e a fórmula', () => {
    const text = richTextToPlainText(
      doc(
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Título' }] },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [p('a')] },
            { type: 'listItem', content: [p('b')] },
          ],
        },
        { type: 'paragraph', content: [{ type: 'inlineMath', attrs: { latex: 'x^2' } }] }
      )
    );
    expect(text).toBe('Título\na\nb\n$x^2$');
  });

  it('texto simples volta como veio', () => {
    expect(richTextToPlainText('Linha 1\nLinha 2')).toBe('Linha 1\nLinha 2');
  });

  it('vazio dá texto vazio', () => {
    expect(richTextToPlainText(null)).toBe('');
  });
});

describe('isRichTextEmpty / serializeRichText', () => {
  it('parágrafos em branco são vazio', () => {
    expect(isRichTextEmpty(doc(p(), p()))).toBe(true);
    expect(isRichTextEmpty(null)).toBe(true);
    expect(isRichTextEmpty('   ')).toBe(true);
  });

  it('texto, imagem, fórmula e linha horizontal não são vazio', () => {
    expect(isRichTextEmpty(doc(p('x')))).toBe(false);
    expect(
      isRichTextEmpty(doc({ type: 'image', attrs: { src: 'data:image/png;base64,iVBORw0KGgo=' } }))
    ).toBe(false);
    expect(isRichTextEmpty(doc({ type: 'blockMath', attrs: { latex: 'a' } }))).toBe(false);
    expect(isRichTextEmpty(doc({ type: 'horizontalRule' }))).toBe(false);
  });

  it('serializa o documento, e o vazio vira nulo', () => {
    const full: RichTextDoc = { type: 'doc', content: [p('x')] };
    expect(serializeRichText(full)).toBe(JSON.stringify(full));
    expect(serializeRichText({ type: 'doc', content: [p()] })).toBeNull();
    expect(serializeRichText({ type: 'doc' })).toBeNull();
    expect(serializeRichText(null)).toBeNull();
  });
});
