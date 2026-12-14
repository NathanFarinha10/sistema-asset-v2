import type { Extensions } from '@tiptap/core';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';

export interface RichTextExtensionOptions {
  /** Texto cinza do documento vazio (só no editor). */
  placeholder?: string;
  /** Clique numa fórmula do documento (só no editor): abre a edição dela. */
  onMathClick?: (kind: 'inline' | 'block', pos: number, latex: string) => void;
}

/**
 * O schema do texto livre. O editor e a visão somente leitura usam o MESMO conjunto, e é o schema
 * que decide o que um documento pode conter: nó ou marca que não está aqui nunca é desenhado,
 * por isso a visão não precisa de HTML vindo do servidor.
 */
export function buildRichTextExtensions({
  placeholder,
  onMathClick,
}: RichTextExtensionOptions = {}): Extensions {
  const katexOptions = { throwOnError: false, trust: false };
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
      },
    }),
    Highlight,
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    // Só imagem embutida (data URI): o documento não busca nada fora.
    Image.configure({ allowBase64: true, inline: false }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    InlineMath.configure({
      katexOptions,
      onClick: onMathClick
        ? (node, pos) => onMathClick('inline', pos, String(node.attrs.latex ?? ''))
        : undefined,
    }),
    BlockMath.configure({
      katexOptions: { ...katexOptions, displayMode: true },
      onClick: onMathClick
        ? (node, pos) => onMathClick('block', pos, String(node.attrs.latex ?? ''))
        : undefined,
    }),
    ...(placeholder ? [Placeholder.configure({ placeholder })] : []),
  ];
}
