import Link from 'next/link';

import { EmptyState } from '@/shared/components/ui/States';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <EmptyState
        title="Esta página não existe"
        action={
          <Link
            href="/inicio"
            className="text-body-md text-primary underline-offset-2 hover:underline"
          >
            Voltar ao Dashboard Geral
          </Link>
        }
      >
        Toda página da plataforma está no mapa de navegação (docs/plano/navegacao.json). Use a busca
        (Ctrl+K) para achar a tela certa.
      </EmptyState>
    </div>
  );
}
