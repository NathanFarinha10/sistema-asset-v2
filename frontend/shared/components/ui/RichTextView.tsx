'use client';

import 'katex/dist/katex.min.css';

import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo } from 'react';

import { parseRichText } from '@/shared/lib/richText';
import { cn } from '@/shared/utils/cn';

import { buildRichTextExtensions } from './richTextExtensions';

export interface RichTextViewProps {
  /** O texto livre guardado (JSON do documento, ou texto simples antigo). */
  value: string | null;
  className?: string;
}

/**
 * O texto livre só para ler: o mesmo documento do `RichTextEditor`, com a mesma tipografia e as
 * fórmulas desenhadas. Serve também para a página de impressão (o estilo `@media print` está em
 * `globals.css`, na classe `rich-text`). O documento passa pelo schema do editor: o que não é do
 * schema não aparece, e a imagem que não é embutida é descartada antes (`parseRichText`).
 */
export function RichTextView({ value, className }: RichTextViewProps) {
  const extensions = useMemo(() => buildRichTextExtensions(), []);
  const editor = useEditor({
    extensions,
    content: parseRichText(value) ?? '',
    editable: false,
    // O Next renderiza no servidor primeiro; o documento aparece quando o navegador assume.
    immediatelyRender: false,
    editorProps: { attributes: { class: 'rich-text', 'aria-readonly': 'true' } },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.commands.setContent(parseRichText(value) ?? '', { emitUpdate: false });
  }, [editor, value]);

  return (
    <div className={cn('rich-text-view font-document text-ink', className)}>
      <EditorContent editor={editor} />
    </div>
  );
}
