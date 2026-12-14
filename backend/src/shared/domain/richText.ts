import { z } from 'zod';

/**
 * O texto livre do editor (pauta da ata, parecer do gestor): o documento do editor guardado como
 * JSON (`{ "type": "doc", "content": [...] }`). Texto simples (de antes do editor) também vale e
 * é lido como parágrafos. O servidor confere só o formato e o tamanho; quem desenha o documento é
 * o esquema do editor no frontend, que nunca injeta HTML solto na tela.
 */

/** O limite do documento, com as imagens embutidas (cada uma já chega limitada pelo editor). */
export const RICH_TEXT_MAX_CHARS = 15_000_000;

type Node = { type?: unknown; text?: unknown; content?: unknown };

/** O documento do editor, ou `null` quando o texto é simples (ou não é um documento). */
function parseDoc(value: string): Node | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && (parsed as Node).type === 'doc') {
      return parsed as Node;
    }
  } catch {
    return null;
  }
  return null;
}

/** Diz o que está errado no texto, ou `null` quando ele vale. */
export function richTextProblem(value: string): string | null {
  if (value.length > RICH_TEXT_MAX_CHARS) {
    return 'O texto é grande demais: reduza as imagens ou divida o documento.';
  }
  if (value.trim().startsWith('{') && !parseDoc(value)) {
    return 'O documento do editor está em um formato que não conheço.';
  }
  return null;
}

/** Há algo escrito? Texto, imagem, fórmula, tabela ou linha horizontal contam; parágrafos vazios não. */
export function isRichTextEmpty(value: string | null | undefined): boolean {
  if (!value || !value.trim()) return true;
  const doc = parseDoc(value);
  if (!doc) return false;
  const visit = (node: Node): boolean => {
    if (typeof node.text === 'string' && node.text.trim()) return true;
    if (typeof node.type === 'string' && node.type !== 'doc' && !CONTAINERS.has(node.type)) {
      return true;
    }
    return Array.isArray(node.content) && (node.content as Node[]).some(visit);
  };
  return !visit(doc);
}

/** Os nós que só têm valor pelo que carregam dentro (um parágrafo vazio não diz nada). */
const CONTAINERS = new Set([
  'paragraph',
  'text',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'table',
  'tableRow',
  'tableCell',
  'tableHeader',
  'hardBreak',
]);

/** O campo de texto livre: opcional, com o formato conferido; vazio vira `null`. */
export const richTextField = (label: string) =>
  z
    .string()
    .nullish()
    .transform((value) => (value && value.trim() ? value : null))
    .superRefine((value, context) => {
      const problem = value ? richTextProblem(value) : null;
      if (problem) context.addIssue({ code: 'custom', message: `${label}: ${problem}` });
    });
