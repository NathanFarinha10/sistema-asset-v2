'use client';

import 'katex/dist/katex.min.css';

import { EditorContent, useEditor } from '@tiptap/react';
import katex from 'katex';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { parseRichText, serializeRichText } from '@/shared/lib/richText';
import { cn } from '@/shared/utils/cn';

import { Button } from './Button';
import { buildRichTextExtensions } from './richTextExtensions';
import { RichTextToolbar, type ToolbarPanel } from './RichTextToolbar';

export interface RichTextEditorProps {
  /** O rótulo do campo (acima da barra de formatação). */
  label: string;
  /** O texto guardado: JSON do documento, ou texto simples antigo (cada linha vira um parágrafo). */
  value: string | null;
  /** Recebe o JSON do documento, ou `null` quando ficou vazio. */
  onChange: (json: string | null) => void;
  /** Altura mínima da folha; ela cresce com o conteúdo. */
  minHeight?: string;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** Ícones e símbolos de uso comum numa ata (nome para o leitor de tela, símbolo). */
const SYMBOLS: [string, string][] = [
  ['Marca de verificação', '✔'],
  ['Xis', '✘'],
  ['Aprovado', '✅'],
  ['Reprovado', '❌'],
  ['Atenção', '⚠'],
  ['Estrela', '★'],
  ['Alfinete', '📌'],
  ['Clipe', '📎'],
  ['Marcador cheio', '●'],
  ['Marcador vazio', '○'],
  ['Quadrado', '■'],
  ['Seta para a direita', '→'],
  ['Seta para a esquerda', '←'],
  ['Seta para cima', '↑'],
  ['Seta para baixo', '↓'],
  ['Seta nos dois sentidos', '↔'],
  ['Maior ou igual', '≥'],
  ['Menor ou igual', '≤'],
  ['Diferente', '≠'],
  ['Aproximadamente', '≈'],
  ['Mais ou menos', '±'],
  ['Vezes', '×'],
  ['Dividido', '÷'],
  ['Grau', '°'],
  ['Por cento', '%'],
  ['Por mil', '‰'],
  ['Parágrafo', '§'],
  ['Direitos autorais', '©'],
  ['Marca registrada', '®'],
  ['Euro', '€'],
  ['Elevado ao quadrado', '²'],
  ['Elevado ao cubo', '³'],
  ['Reticências', '…'],
  ['Travessão', '—'],
];

type MathPanel =
  | { mode: 'new'; kind: 'inline' | 'block'; latex: string }
  | { mode: 'edit'; kind: 'inline' | 'block'; latex: string; pos: number };

/** A fórmula desenhada com o KaTeX, no elemento (sem HTML solto): erro de sintaxe aparece em cor de erro. */
function FormulaPreview({ latex, block }: { latex: string; block: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.textContent = '';
    if (latex.trim() === '') return;
    katex.render(latex, element, { displayMode: block, throwOnError: false, trust: false });
  }, [latex, block]);
  return (
    <div
      ref={ref}
      aria-label="Pré-visualização da fórmula"
      className="min-h-10 overflow-x-auto rounded-sm border border-hairline bg-canvas-soft px-3 py-2"
    />
  );
}

function normalizeUrl(raw: string): string | null {
  const text = raw.trim();
  if (text === '') return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

const PANEL_CLASS = 'flex flex-col gap-3 border-b border-hairline bg-canvas-soft px-3 py-3';
const FIELD_CLASS = cn(
  'w-full rounded-sm border border-hairline-input bg-canvas px-3 py-2 text-body-md text-ink',
  'placeholder:text-ink-mute focus:border-primary focus:ring-2 focus:ring-primary/25 focus:outline-none'
);

/**
 * O editor de texto livre, com a cara de um documento: uma folha longa com barra de formatação
 * (títulos, estilos, listas, tabela, imagem, fórmula, símbolos, link). Guarda o documento como
 * JSON do TipTap/ProseMirror; para ler sem editar use `RichTextView`.
 *
 * Imagens ficam embutidas no próprio texto (até 2 MB cada), então o documento é autossuficiente
 * e vai inteiro para o PDF.
 */
export function RichTextEditor({
  label,
  value,
  onChange,
  minHeight = '24rem',
  disabled = false,
  placeholder,
  className,
}: RichTextEditorProps) {
  const labelId = useId();
  const [panel, setPanel] = useState<ToolbarPanel>(null);
  const [math, setMath] = useState<MathPanel>({ mode: 'new', kind: 'inline', latex: '' });
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const emitted = useRef<string | null>(value);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const extensions = useMemo(
    () =>
      buildRichTextExtensions({
        placeholder,
        onMathClick: (kind, pos, latex) => {
          setMath({ mode: 'edit', kind, pos, latex });
          setPanel('math');
        },
      }),
    [placeholder]
  );

  const editor = useEditor({
    extensions,
    content: parseRichText(value) ?? '',
    editable: !disabled,
    // O Next renderiza no servidor primeiro; o editor aparece quando o navegador assume.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'rich-text',
        style: `min-height: ${minHeight}`,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': labelId,
      },
    },
    onUpdate: ({ editor: current }) => {
      const next = serializeRichText(current.getJSON() as Parameters<typeof serializeRichText>[0]);
      emitted.current = next;
      onChangeRef.current(next);
    },
  });

  // Quem usa o editor pode trocar o valor de fora (limpar, carregar outra ata): acompanha.
  useEffect(() => {
    if (!editor || editor.isDestroyed || value === emitted.current) return;
    emitted.current = value;
    editor.commands.setContent(parseRichText(value) ?? '', { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(!disabled);
  }, [editor, disabled]);

  const openPanel = (next: ToolbarPanel) => {
    setError(null);
    if (next === 'link' && editor) {
      setLinkUrl(String(editor.getAttributes('link').href ?? ''));
    }
    if (next === 'math') setMath({ mode: 'new', kind: 'inline', latex: '' });
    setPanel(next);
  };

  const applyLink = () => {
    if (!editor) return;
    const href = normalizeUrl(linkUrl);
    if (!href) {
      setError('Informe um endereço válido (https://…, http://… ou mailto:…).');
      return;
    }
    setError(null);
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain
        .insertContent({
          type: 'text',
          text: linkUrl.trim(),
          marks: [{ type: 'link', attrs: { href } }],
        })
        .run();
    } else {
      chain.extendMarkRange('link').setLink({ href }).run();
    }
    setPanel(null);
  };

  const removeLink = () => {
    editor?.chain().focus().extendMarkRange('link').unsetLink().run();
    setPanel(null);
  };

  const applyMath = () => {
    if (!editor || math.latex.trim() === '') return;
    const latex = math.latex.trim();
    const chain = editor.chain().focus();
    if (math.mode === 'edit') {
      if (math.kind === 'block') chain.updateBlockMath({ latex, pos: math.pos }).run();
      else chain.updateInlineMath({ latex, pos: math.pos }).run();
    } else if (math.kind === 'block') {
      chain.insertBlockMath({ latex }).run();
    } else {
      chain.insertInlineMath({ latex }).run();
    }
    setPanel(null);
  };

  const removeMath = () => {
    if (!editor || math.mode !== 'edit') return;
    const chain = editor.chain().focus();
    if (math.kind === 'block') chain.deleteBlockMath({ pos: math.pos }).run();
    else chain.deleteInlineMath({ pos: math.pos }).run();
    setPanel(null);
  };

  const insertImage = (file: File) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Use uma imagem PNG, JPG, WEBP ou GIF.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('A imagem passa de 2 MB. Reduza o arquivo e tente de novo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setError(null);
        editor?.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
      }
    };
    reader.onerror = () => setError('Não foi possível ler a imagem.');
    reader.readAsDataURL(file);
  };

  return (
    <div role="group" aria-labelledby={labelId} className={cn('flex flex-col gap-1.5', className)}>
      <span id={labelId} className="text-body-md font-medium text-ink-secondary">
        {label}
      </span>
      <div
        className={cn(
          'rounded-md border border-hairline-input bg-canvas-soft',
          'focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25',
          disabled && 'opacity-70'
        )}
      >
        {disabled ? null : (
          <RichTextToolbar
            editor={editor}
            panel={panel}
            onPanel={openPanel}
            onPickImage={() => fileInput.current?.click()}
          />
        )}

        {panel === 'link' ? (
          <div role="group" aria-label="Link" className={PANEL_CLASS}>
            <label className="flex flex-col gap-1.5 text-body-md font-medium text-ink-secondary">
              Endereço do link
              <input
                type="text"
                inputMode="url"
                className={FIELD_CLASS}
                value={linkUrl}
                placeholder="https://"
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyLink();
                  }
                }}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={applyLink}>
                Aplicar link
              </Button>
              {editor?.isActive('link') ? (
                <Button variant="ghost" size="sm" onClick={removeLink}>
                  Remover link
                </Button>
              ) : null}
              <Button variant="ghost" size="sm" onClick={() => setPanel(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}

        {panel === 'math' ? (
          <div role="group" aria-label="Fórmula" className={PANEL_CLASS}>
            <label className="flex flex-col gap-1.5 text-body-md font-medium text-ink-secondary">
              Fórmula em LaTeX
              <textarea
                rows={2}
                className={cn(FIELD_CLASS, 'font-mono')}
                value={math.latex}
                placeholder="\frac{a}{b} + \sqrt{x^2}"
                onChange={(event) => setMath({ ...math, latex: event.target.value })}
              />
            </label>
            {math.mode === 'new' ? (
              <fieldset className="flex flex-wrap items-center gap-4 text-body-md text-ink-secondary">
                <legend className="sr-only">Posição da fórmula</legend>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`${labelId}-math-kind`}
                    checked={math.kind === 'inline'}
                    onChange={() => setMath({ ...math, kind: 'inline' })}
                  />
                  Dentro do texto
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={`${labelId}-math-kind`}
                    checked={math.kind === 'block'}
                    onChange={() => setMath({ ...math, kind: 'block' })}
                  />
                  Em linha própria
                </label>
              </fieldset>
            ) : null}
            <FormulaPreview latex={math.latex} block={math.kind === 'block'} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={math.latex.trim() === ''}
                onClick={applyMath}
              >
                {math.mode === 'edit' ? 'Atualizar fórmula' : 'Inserir fórmula'}
              </Button>
              {math.mode === 'edit' ? (
                <Button variant="ghost" size="sm" onClick={removeMath}>
                  Remover fórmula
                </Button>
              ) : null}
              <Button variant="ghost" size="sm" onClick={() => setPanel(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}

        {panel === 'symbols' ? (
          <div role="group" aria-label="Ícones e símbolos" className={cn(PANEL_CLASS, 'gap-2')}>
            <div className="flex flex-wrap gap-1">
              {SYMBOLS.map(([name, symbol]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  title={name}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => editor?.chain().focus().insertContent(symbol).run()}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-sm border border-hairline bg-canvas text-body-lg text-ink hover:bg-primary-subdued/60"
                >
                  {symbol}
                </button>
              ))}
            </div>
            <div>
              <Button variant="ghost" size="sm" onClick={() => setPanel(null)}>
                Fechar
              </Button>
            </div>
          </div>
        ) : null}

        <input
          ref={fileInput}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-label="Escolher imagem"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) insertImage(file);
          }}
        />

        <div className="p-4">
          <div className="rich-text-sheet mx-auto max-w-4xl border border-hairline bg-canvas px-10 py-8 font-document text-ink shadow-level-1">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
