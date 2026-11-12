'use client';

import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import { AUTH_DISABLED } from '@/modules/management/auth';
import { Card } from '@/shared/components/ui/Card';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { cn } from '@/shared/utils/cn';

import { applyTheme, readTheme, type Theme } from '../utils/theme';

import { DevUserCard } from './DevUserCard';

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Escuro', icon: Moon },
];

/** A conta da pessoa (`/conta`): por enquanto, só a preferência de tema. */
export function AccountView() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'light' as Theme);

  const choose = (next: Theme) => {
    applyTheme(next);
    listeners.forEach((listener) => listener());
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Minha conta"
        question="Senha, preferências, tema e densidade das tabelas."
        badges={<Pill tone="gold">Rascunho</Pill>}
      />
      <Card title="Tema" description="Vale para este navegador.">
        <div role="radiogroup" aria-label="Tema" className="flex gap-3">
          {THEMES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={theme === id}
              onClick={() => choose(id)}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-button-md transition-colors',
                theme === id
                  ? 'border-primary bg-primary-subdued text-primary'
                  : 'border-hairline-input text-ink-secondary hover:bg-canvas-soft'
              )}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </Card>
      {AUTH_DISABLED ? <DevUserCard /> : null}
    </div>
  );
}
