import { describe, expect, it } from 'vitest';

import { isRichTextEmpty, richTextField, richTextProblem } from './richText';

const doc = (...content: unknown[]) => JSON.stringify({ type: 'doc', content });
const paragraph = (text?: string) => ({
  type: 'paragraph',
  ...(text ? { content: [{ type: 'text', text }] } : {}),
});

describe('texto livre do editor', () => {
  it('texto simples (de antes do editor) vale', () => {
    expect(richTextProblem('Pauta: aprovar a compra.')).toBeNull();
    expect(isRichTextEmpty('Pauta: aprovar a compra.')).toBe(false);
  });

  it('o documento do editor vale; JSON que não é documento não vale', () => {
    expect(richTextProblem(doc(paragraph('Olá')))).toBeNull();
    expect(richTextProblem('{"type":"outro"}')).toMatch(/formato/);
    expect(richTextProblem('{quebrado')).toMatch(/formato/);
  });

  it('recusa o que passa do limite', () => {
    expect(richTextProblem('x'.repeat(15_000_001))).toMatch(/grande demais/);
  });

  it('vazio é nulo, espaço, parágrafos sem nada ou documento sem conteúdo', () => {
    expect(isRichTextEmpty(null)).toBe(true);
    expect(isRichTextEmpty('   ')).toBe(true);
    expect(isRichTextEmpty(doc())).toBe(true);
    expect(isRichTextEmpty(doc(paragraph(), paragraph()))).toBe(true);
    expect(isRichTextEmpty(doc(paragraph(' ')))).toBe(true);
  });

  it('imagem, fórmula e linha horizontal contam como conteúdo, mesmo sem texto', () => {
    expect(
      isRichTextEmpty(doc({ type: 'image', attrs: { src: 'data:image/png;base64,AAAA' } })),
    ).toBe(false);
    expect(isRichTextEmpty(doc({ type: 'inlineMath', attrs: { latex: 'x^2' } }))).toBe(false);
    expect(isRichTextEmpty(doc({ type: 'horizontalRule' }))).toBe(false);
  });

  it('o campo do corpo vira nulo quando vazio e acusa o formato com o nome do campo', () => {
    const schema = richTextField('A pauta');
    expect(schema.parse('')).toBeNull();
    expect(schema.parse(undefined)).toBeNull();
    expect(schema.parse(doc(paragraph('Oi')))).toBe(doc(paragraph('Oi')));
    const bad = schema.safeParse('{"type":"x"}');
    expect(bad.success).toBe(false);
    expect(bad.success ? '' : bad.error.issues[0].message).toMatch(/^A pauta:/);
  });
});
