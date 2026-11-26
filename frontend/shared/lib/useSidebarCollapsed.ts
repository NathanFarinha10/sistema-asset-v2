'use client';

import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'hub.sidebar';
const CHANGED = 'hub:sidebar-changed';

/** Só "expanded" abre a barra; qualquer outro valor (ou nada) deixa o padrão: recolhida. */
export const parseSidebarPreference = (raw: string | null): boolean => raw !== 'expanded';

/** Quando o armazenamento falha, a escolha vale só até recarregar a página. */
let memory: boolean | null = null;

function read(): boolean {
  if (memory !== null) return memory;
  try {
    return parseSidebarPreference(window.localStorage.getItem(KEY));
  } catch {
    return true;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/**
 * A barra lateral abre **recolhida** (ícones pequenos), para dar espaço ao conteúdo (pedido de
 * 26/11/2026). Quem a expande tem a escolha lembrada neste navegador; é só conveniência, então o
 * armazenamento pode falhar sem quebrar nada.
 */
export function useSidebarCollapsed(): [boolean, () => void] {
  const collapsed = useSyncExternalStore(subscribe, read, () => true);
  const toggle = useCallback(() => {
    const next = !read();
    try {
      window.localStorage.setItem(KEY, next ? 'collapsed' : 'expanded');
      memory = null;
    } catch {
      memory = next;
    }
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [collapsed, toggle];
}
