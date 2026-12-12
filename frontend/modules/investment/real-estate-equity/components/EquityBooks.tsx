'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { parseUrlContext, withContext } from '@/shared/lib/urlContext';
import { useRemote } from '@/shared/lib/useRemote';
import { formatNumber } from '@/shared/utils/format';

import { listBooks } from '../services/equity.service';

import { BookEditor } from './BookEditor';
import { useEquityQuery } from './EquityDashboard';

export const BOOKS_HREF = '/operacao/real-estate-equity/books';
export const bookHref = (id: string): string => `${BOOKS_HREF}/${id}`;

const loadBooks = (key: string) => listBooks(new URLSearchParams(key.split('#')[0]));

/**
 * Operação › Monitoramento › Real Estate Equity › Books (pacote real-estate-equity, regra 1.8): os
 * cenários de alocação. A lista abre cada book na sua própria página, onde os gráficos têm a
 * largura toda. Só se acrescenta: editar guarda a versão anterior, e encerrar fecha a vigência (o
 * sistema anterior excluía).
 */
export function EquityBooks({ canManage }: { canManage: boolean }) {
  const query = useEquityQuery();
  const params = useSearchParams();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const remote = useRemote(`${query}#${version}`, loadBooks);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const books = remote.data;
  const context = parseUrlContext(params);

  return (
    <div className="flex flex-col gap-4">
      {canManage ? (
        <div>
          <Button size="sm" onClick={() => setCreating(true)}>
            Novo book
          </Button>
        </div>
      ) : null}
      {books.length === 0 ? (
        <EmptyState title="Nenhum book">
          Um book soma os fluxos de empreendimentos, uma fatia de cada.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Books">
          {books.map((book) => (
            <li key={book.id}>
              <Link
                href={withContext(bookHref(book.id), context)}
                className="flex h-full flex-col gap-1 rounded-lg border border-hairline bg-canvas px-5 py-4 transition-colors hover:bg-canvas-soft"
              >
                <span className="text-body-md font-medium text-ink-heading">{book.nome}</span>
                <span className="tnum text-caption text-ink-mute">
                  {formatNumber(book.empreendimentos)} empreendimentos
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating ? (
        <BookEditor
          book={null}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            router.push(withContext(bookHref(id), context));
          }}
        />
      ) : null}
    </div>
  );
}
