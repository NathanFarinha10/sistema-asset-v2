'use client';

import { useEditorState } from '@tiptap/react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Sigma,
  Smile,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/shared/utils/cn';

export type ToolbarPanel = 'link' | 'math' | 'symbols' | null;

interface ToolButtonProps {
  label: string;
  onClick: () => void;
  /** Botão de liga/desliga: informa o estado ao leitor de tela. */
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

function ToolButton({ label, onClick, active, disabled, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      // Mantém o foco e a seleção no texto ao clicar.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-ink-secondary transition-colors',
        'hover:bg-primary-subdued/60 hover:text-ink',
        'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent',
        active && 'bg-primary-subdued text-primary'
      )}
    >
      {children}
    </button>
  );
}

function TextToolButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-sm px-2 text-button-sm text-ink-secondary transition-colors hover:bg-primary-subdued/60 hover:text-ink"
    >
      {children}
    </button>
  );
}

function Divider() {
  return (
    <span role="separator" aria-orientation="vertical" className="mx-1 h-5 w-px bg-hairline" />
  );
}

const ICON = 'size-4';

export interface RichTextToolbarProps {
  editor: Editor | null;
  panel: ToolbarPanel;
  onPanel: (panel: ToolbarPanel) => void;
  onPickImage: () => void;
}

/** A barra de formatação do editor de texto livre. Tudo é botão com `aria-label` em português. */
export function RichTextToolbar({ editor, panel, onPanel, onPickImage }: RichTextToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return null;
      const alignment = (['center', 'right', 'justify'] as const).find((value) =>
        current.isActive({ textAlign: value })
      );
      return {
        bold: current.isActive('bold'),
        italic: current.isActive('italic'),
        underline: current.isActive('underline'),
        strike: current.isActive('strike'),
        highlight: current.isActive('highlight'),
        code: current.isActive('code'),
        paragraph: current.isActive('paragraph'),
        h1: current.isActive('heading', { level: 1 }),
        h2: current.isActive('heading', { level: 2 }),
        h3: current.isActive('heading', { level: 3 }),
        alignment: alignment ?? 'left',
        bullet: current.isActive('bulletList'),
        ordered: current.isActive('orderedList'),
        task: current.isActive('taskList'),
        quote: current.isActive('blockquote'),
        link: current.isActive('link'),
        inTable: current.isActive('table'),
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });

  if (!editor || !state) {
    return (
      <div
        role="toolbar"
        aria-label="Formatação do texto"
        className="min-h-11 border-b border-hairline bg-canvas px-2 py-1.5"
      />
    );
  }

  const run = () => editor.chain().focus();

  return (
    <div
      role="toolbar"
      aria-label="Formatação do texto"
      className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-t-md border-b border-hairline bg-canvas px-2 py-1.5"
    >
      <ToolButton label="Desfazer" disabled={!state.canUndo} onClick={() => run().undo().run()}>
        <Undo2 aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton label="Refazer" disabled={!state.canRedo} onClick={() => run().redo().run()}>
        <Redo2 aria-hidden="true" className={ICON} />
      </ToolButton>
      <Divider />
      <ToolButton
        label="Parágrafo"
        active={state.paragraph}
        onClick={() => run().setParagraph().run()}
      >
        <Pilcrow aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Título 1"
        active={state.h1}
        onClick={() => run().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Título 2"
        active={state.h2}
        onClick={() => run().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Título 3"
        active={state.h3}
        onClick={() => run().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 aria-hidden="true" className={ICON} />
      </ToolButton>
      <Divider />
      <ToolButton label="Negrito" active={state.bold} onClick={() => run().toggleBold().run()}>
        <Bold aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton label="Itálico" active={state.italic} onClick={() => run().toggleItalic().run()}>
        <Italic aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Sublinhado"
        active={state.underline}
        onClick={() => run().toggleUnderline().run()}
      >
        <Underline aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton label="Tachado" active={state.strike} onClick={() => run().toggleStrike().run()}>
        <Strikethrough aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Realçar"
        active={state.highlight}
        onClick={() => run().toggleHighlight().run()}
      >
        <Highlighter aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Código em linha"
        active={state.code}
        onClick={() => run().toggleCode().run()}
      >
        <Code aria-hidden="true" className={ICON} />
      </ToolButton>
      <Divider />
      <ToolButton
        label="Alinhar à esquerda"
        active={state.alignment === 'left'}
        onClick={() => run().setTextAlign('left').run()}
      >
        <AlignLeft aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Centralizar"
        active={state.alignment === 'center'}
        onClick={() => run().setTextAlign('center').run()}
      >
        <AlignCenter aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Alinhar à direita"
        active={state.alignment === 'right'}
        onClick={() => run().setTextAlign('right').run()}
      >
        <AlignRight aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Justificar"
        active={state.alignment === 'justify'}
        onClick={() => run().setTextAlign('justify').run()}
      >
        <AlignJustify aria-hidden="true" className={ICON} />
      </ToolButton>
      <Divider />
      <ToolButton
        label="Lista com marcadores"
        active={state.bullet}
        onClick={() => run().toggleBulletList().run()}
      >
        <List aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Lista numerada"
        active={state.ordered}
        onClick={() => run().toggleOrderedList().run()}
      >
        <ListOrdered aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Lista de tarefas"
        active={state.task}
        onClick={() => run().toggleTaskList().run()}
      >
        <ListChecks aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Citação"
        active={state.quote}
        onClick={() => run().toggleBlockquote().run()}
      >
        <Quote aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton label="Linha horizontal" onClick={() => run().setHorizontalRule().run()}>
        <Minus aria-hidden="true" className={ICON} />
      </ToolButton>
      <Divider />
      <ToolButton
        label="Link"
        active={state.link || panel === 'link'}
        onClick={() => onPanel(panel === 'link' ? null : 'link')}
      >
        <Link2 aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Inserir tabela"
        onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
      >
        <Table2 aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton label="Inserir imagem" onClick={onPickImage}>
        <ImagePlus aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Inserir fórmula"
        active={panel === 'math'}
        onClick={() => onPanel(panel === 'math' ? null : 'math')}
      >
        <Sigma aria-hidden="true" className={ICON} />
      </ToolButton>
      <ToolButton
        label="Ícones e símbolos"
        active={panel === 'symbols'}
        onClick={() => onPanel(panel === 'symbols' ? null : 'symbols')}
      >
        <Smile aria-hidden="true" className={ICON} />
      </ToolButton>
      {state.inTable ? (
        <>
          <Divider />
          <TextToolButton
            label="Acrescentar linha abaixo"
            onClick={() => run().addRowAfter().run()}
          >
            + Linha
          </TextToolButton>
          <TextToolButton
            label="Acrescentar coluna à direita"
            onClick={() => run().addColumnAfter().run()}
          >
            + Coluna
          </TextToolButton>
          <TextToolButton label="Remover a linha" onClick={() => run().deleteRow().run()}>
            − Linha
          </TextToolButton>
          <TextToolButton label="Remover a coluna" onClick={() => run().deleteColumn().run()}>
            − Coluna
          </TextToolButton>
          <TextToolButton label="Excluir a tabela" onClick={() => run().deleteTable().run()}>
            Excluir tabela
          </TextToolButton>
        </>
      ) : null}
    </div>
  );
}
