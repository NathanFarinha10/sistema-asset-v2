import { z } from 'zod';

/**
 * O texto livre do sistema (pauta da ata, parecer do gestor…): um documento ProseMirror/TipTap
 * guardado como JSON em texto. Aqui moram só as funções puras; o editor está em
 * `shared/components/ui/RichTextEditor`.
 *
 * Um texto simples antigo (sem JSON) continua legível: cada linha vira um parágrafo.
 */

export interface RichTextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichTextNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}

export interface RichTextDoc {
  type: 'doc';
  content?: RichTextNode[];
}

/** Só confere o envelope: `doc` com lista de objetos que têm `type`. Cada nó é validado pelo schema do editor. */
const nodeSchema = z.looseObject({ type: z.string().min(1) });
export const richTextDocSchema = z.looseObject({
  type: z.literal('doc'),
  content: z.array(nodeSchema).optional(),
});

/** Nós que contam como conteúdo mesmo sem texto. */
const NON_TEXT_CONTENT = new Set(['image', 'inlineMath', 'blockMath', 'horizontalRule']);
/** Nós de bloco: o texto simples os separa por quebra de linha. */
const BLOCK_NODES = new Set([
  'paragraph',
  'heading',
  'blockquote',
  'listItem',
  'taskItem',
  'tableRow',
  'codeBlock',
  'blockMath',
  'horizontalRule',
]);

const DATA_IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i;

/**
 * A imagem do documento só vale se vier embutida (`data:image/…`). Vindo de fora (URL), o nó sai:
 * o texto guardado no servidor nunca faz o navegador de quem lê buscar nada na internet.
 */
function keepSafe(node: RichTextNode): RichTextNode | null {
  if (node.type === 'image') {
    const src = node.attrs?.src;
    return typeof src === 'string' && DATA_IMAGE.test(src) ? node : null;
  }
  if (!node.content) return node;
  const content = node.content.flatMap((child) => {
    const kept = keepSafe(child);
    return kept ? [kept] : [];
  });
  return { ...node, content };
}

function fromPlainText(text: string): RichTextDoc | null {
  if (text.trim() === '') return null;
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  return {
    type: 'doc',
    content: lines.map((line) =>
      line === ''
        ? { type: 'paragraph' }
        : { type: 'paragraph', content: [{ type: 'text', text: line }] }
    ),
  };
}

/**
 * Lê o valor guardado: JSON de documento válido → o documento; texto simples → parágrafos; vazio
 * → `null`. Nunca lança: o que não é documento é tratado como texto simples.
 */
export function parseRichText(value: string | null | undefined): RichTextDoc | null {
  if (value === null || value === undefined) return null;
  const raw = value.trim();
  if (raw === '') return null;
  if (raw.startsWith('{')) {
    try {
      const parsed = richTextDocSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        const doc = parsed.data as RichTextDoc;
        const safe = keepSafe(doc);
        return safe ? ({ ...doc, content: safe.content ?? [] } as RichTextDoc) : doc;
      }
    } catch {
      // Não era JSON: segue como texto simples.
    }
  }
  return fromPlainText(value);
}

function collectText(node: RichTextNode, out: string[]): void {
  if (node.type === 'text') {
    out.push(node.text ?? '');
    return;
  }
  if (node.type === 'hardBreak') {
    out.push('\n');
    return;
  }
  if (node.type === 'inlineMath' || node.type === 'blockMath') {
    const latex = node.attrs?.latex;
    if (typeof latex === 'string' && latex !== '') out.push(`$${latex}$`);
  }
  const children = node.content ?? [];
  children.forEach((child, index) => {
    collectText(child, out);
    if (BLOCK_NODES.has(child.type) && index < children.length - 1) out.push('\n');
  });
}

function hasNonTextContent(node: RichTextNode): boolean {
  if (NON_TEXT_CONTENT.has(node.type)) return true;
  return (node.content ?? []).some(hasNonTextContent);
}

/** O texto do documento sem formatação, para resumo, busca e lista. Blocos viram linhas. */
export function richTextToPlainText(value: string | null | undefined): string {
  const doc = parseRichText(value);
  if (!doc) return '';
  const out: string[] = [];
  const blocks = doc.content ?? [];
  blocks.forEach((block, index) => {
    collectText(block, out);
    if (index < blocks.length - 1) out.push('\n');
  });
  return out
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Vazio: sem texto, imagem, fórmula nem linha horizontal. Só parágrafos em branco é vazio. */
export function isRichTextEmpty(value: string | null | undefined): boolean {
  const doc = parseRichText(value);
  if (!doc) return true;
  if ((doc.content ?? []).some(hasNonTextContent)) return false;
  return richTextToPlainText(value) === '';
}

/** O valor para guardar: o JSON do documento, ou `null` quando está vazio. */
export function serializeRichText(doc: RichTextDoc | null | undefined): string | null {
  if (!doc) return null;
  const json = JSON.stringify(doc);
  return isRichTextEmpty(json) ? null : json;
}
