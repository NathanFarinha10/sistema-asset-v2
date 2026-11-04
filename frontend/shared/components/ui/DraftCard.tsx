import { Construction } from 'lucide-react';

import { Button } from './Button';
import { Card } from './Card';

/**
 * As ações previstas da página, desativadas com a dica "em construção". A primeira é a ação
 * principal (pílula azul); as demais são secundárias. Uma primária por tela.
 */
export function DraftActions({ actions }: { actions: string[] }) {
  return (
    <>
      {actions.map((action, index) => (
        <span key={action} title="Em construção">
          <Button variant={index === 0 ? 'primary' : 'secondary'} disabled>
            {action}
          </Button>
        </span>
      ))}
    </>
  );
}

export interface DraftCardProps {
  /** Título do cartão; padrão "O que esta página vai mostrar". */
  title?: string;
  /** O conteúdo previsto. */
  content: string;
}

/** O conteúdo previsto de uma página ou aba que ainda é rascunho. */
export function DraftCard({ title = 'O que esta página vai mostrar', content }: DraftCardProps) {
  return (
    <Card title={title}>
      <p className="text-body-lg text-ink">{content}</p>
      <p className="mt-5 flex items-center gap-2 text-caption text-ink-mute">
        <Construction size={14} aria-hidden="true" />
        Rascunho: esta página ainda não tem dado.
      </p>
    </Card>
  );
}
