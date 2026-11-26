'use client';

import { Search } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';

import { cn } from '@/shared/utils/cn';
import { searchItems, type SearchItem } from '@/shared/utils/search';

export interface CommandPaletteProps {
  items: SearchItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (item: SearchItem) => void;
  placeholder?: string;
  /**
   * Busca nos dados (fundos, ativos, pessoas…), chamada depois de uma pausa na digitação e com pelo
   * menos 2 letras. Os resultados entram depois das telas. Sem ela, a busca é só local.
   */
  onRemoteSearch?: (query: string) => Promise<SearchItem[]>;
}

const NO_ITEMS: SearchItem[] = [];
const REMOTE_MIN_LENGTH = 2;
const REMOTE_DELAY_MS = 250;

/**
 * Busca global (Ctrl+K): modal de nível 3, raio 16px, resultados agrupados
 * (DESIGN.md › Navegação). Setas navegam, Enter abre, Esc fecha. Acha telas na hora e, com
 * `onRemoteSearch`, também os dados do Cadastro.
 */
export function CommandPalette({
  items,
  open,
  onOpenChange,
  onSelect,
  placeholder = 'Buscar telas, fundos, ativos, pessoas…',
  onRemoteSearch,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const [remote, setRemote] = useState<{ query: string; items: SearchItem[] } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim();

  useEffect(() => {
    if (!open || !onRemoteSearch || term.length < REMOTE_MIN_LENGTH) return;
    let active = true;
    const timer = window.setTimeout(() => {
      onRemoteSearch(term).then(
        (found) => {
          if (active) setRemote({ query: term, items: found });
        },
        () => {
          if (active) setRemote({ query: term, items: [] });
        }
      );
    }, REMOTE_DELAY_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, term, onRemoteSearch]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // A resposta só vale para o que está digitado agora; a de uma digitação anterior some.
  const remoteItems = remote?.query === term ? remote.items : NO_ITEMS;
  const searching =
    onRemoteSearch !== undefined && term.length >= REMOTE_MIN_LENGTH && remote?.query !== term;
  const results = useMemo(
    () => [...searchItems(items, query), ...remoteItems],
    [items, query, remoteItems]
  );
  const groups = useMemo(() => {
    const byGroup = new Map<string, SearchItem[]>();
    for (const item of results) byGroup.set(item.group, [...(byGroup.get(item.group) ?? []), item]);
    return [...byGroup.entries()];
  }, [results]);

  if (!open) return null;

  const close = () => {
    setQuery('');
    setHighlighted(0);
    onOpenChange(false);
  };
  const choose = (item: SearchItem) => {
    onSelect(item);
    close();
  };

  const onInputKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlighted((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlighted((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && results[highlighted]) {
      choose(results[highlighted]);
    } else if (event.key === 'Escape') {
      close();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Fechar busca"
        className="absolute inset-0 cursor-default bg-shadow-navy/40"
        onClick={close}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca global"
        className="relative w-full max-w-xl overflow-hidden rounded-xl border border-hairline bg-canvas shadow-level-3"
      >
        <label className="flex items-center gap-3 border-b border-hairline px-4">
          <Search size={18} className="text-ink-mute" />
          <span className="sr-only">Buscar</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHighlighted(0);
            }}
            onKeyDown={onInputKey}
            placeholder={placeholder}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-results"
            aria-activedescendant={
              results[highlighted] ? `cmd-${results[highlighted].id}` : undefined
            }
            className="h-12 flex-1 bg-transparent text-body-lg text-ink placeholder:text-ink-mute focus:outline-none"
          />
          <kbd className="rounded-xs border border-hairline px-1.5 text-caption text-ink-mute">
            Esc
          </kbd>
        </label>
        <div
          id="command-palette-results"
          role="listbox"
          className="max-h-[50vh] overflow-y-auto py-2"
        >
          {results.length === 0 && !searching ? (
            <p className="px-4 py-6 text-center text-body-md text-ink-mute">
              Nada encontrado para “{query}”.
            </p>
          ) : null}
          {searching ? (
            <p role="status" className="px-4 py-2 text-caption text-ink-mute">
              Buscando fundos, ativos, emissores e pessoas…
            </p>
          ) : null}
          {groups.map(([group, groupItems]) => (
            <div key={group} className="py-1">
              <p className="micro-cap px-4 py-1 text-ink-mute">{group}</p>
              {groupItems.map((item) => {
                const index = results.indexOf(item);
                const active = index === highlighted;
                return (
                  <div
                    key={item.id}
                    id={`cmd-${item.id}`}
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => choose(item)}
                    className={cn(
                      'mx-2 flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-body-md',
                      active ? 'bg-primary-subdued text-ink-heading' : 'text-ink'
                    )}
                  >
                    <span>{item.label}</span>
                    {item.keywords ? (
                      <span className="truncate text-caption text-ink-mute">{item.keywords}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
