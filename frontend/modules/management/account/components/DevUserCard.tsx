'use client';

import { useSyncExternalStore } from 'react';

import { DEV_SECOND_SESSION, DEV_SESSION } from '@/modules/management/auth';
import { Card } from '@/shared/components/ui/Card';
import { cn } from '@/shared/utils/cn';

import { applyDevUser, readDevUser, type DevUserChoice } from '../utils/devUser';

const noop = () => () => {};
const read = (): DevUserChoice => readDevUser(document.cookie);

const USERS: { id: DevUserChoice; name: string; hint: string }[] = [
  { id: 'primeiro', name: DEV_SESSION.name, hint: 'Quem pede.' },
  { id: 'segundo', name: DEV_SECOND_SESSION.name, hint: 'Quem aprova o que o outro pediu.' },
];

/**
 * Só no desenvolvimento sem autenticação: troca entre os dois usuários fixos, para testar o
 * segundo olho (quem pede não aprova) num ambiente que só tem uma pessoa. A escolha fica num
 * cookie deste navegador, que a API também lê.
 */
export function DevUserCard() {
  const current = useSyncExternalStore(noop, read, () => 'primeiro' as DevUserChoice);

  const choose = (next: DevUserChoice) => {
    if (next === current) return;
    applyDevUser(next);
  };

  return (
    <Card
      title="Usuário de desenvolvimento"
      description="Só existe no modo local sem login. Troque para aprovar um pedido feito pelo outro usuário."
    >
      <div
        role="radiogroup"
        aria-label="Usuário de desenvolvimento"
        className="flex flex-wrap gap-3"
      >
        {USERS.map(({ id, name, hint }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={current === id}
            onClick={() => choose(id)}
            className={cn(
              'flex cursor-pointer flex-col items-start gap-1 rounded-lg border px-4 py-2 text-left transition-colors',
              current === id
                ? 'border-primary bg-primary-subdued text-primary'
                : 'border-hairline-input text-ink-secondary hover:bg-canvas-soft'
            )}
          >
            <span className="text-button-md">{name}</span>
            <span className="text-caption">{hint}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
