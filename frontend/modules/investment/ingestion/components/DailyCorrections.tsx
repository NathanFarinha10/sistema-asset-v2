'use client';

import { useState, type FormEvent } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';

import { returnDailyToReview, voidDailyReview } from '../services/dailyPortfolio.service';

type Mode = 'return' | 'void' | null;

const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível concluir a ação.';

/**
 * Corrigir sem apagar: voltar a etapa (cancela o pedido pendente) e anular a carteira com o
 * upload. O arquivo e a revisão ficam guardados; a anulação de carteira publicada passa por
 * aprovação de outra pessoa.
 */
export function DailyCorrections({
  reviewId,
  pending,
  published,
  refresh,
}: {
  reviewId: string;
  pending: boolean;
  published: boolean;
  refresh: () => void;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const motivo = String(new FormData(event.currentTarget).get('motivo') ?? '').trim();
    if (!motivo || !mode) return;
    setBusy(true);
    setError('');
    try {
      if (mode === 'return') {
        await returnDailyToReview(reviewId, motivo);
        refresh();
        return;
      }
      const result = await voidDailyReview(reviewId, motivo);
      if (result.anulada) {
        refresh();
        return;
      }
      setNotice(
        'Pedido de anulação enviado. Outra pessoa precisa aprová-lo em Atividades → Aprovações.'
      );
      setMode(null);
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PanelSection title="Corrigir ou anular">
      <p className="text-body-md text-ink-secondary">
        Nada é apagado: o arquivo enviado e esta revisão ficam guardados, mas deixam de valer para o
        dia.
      </p>
      {notice ? <p role="status">{notice}</p> : null}
      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          {pending ? (
            <Button variant="secondary" onClick={() => setMode('return')}>
              Voltar para a revisão
            </Button>
          ) : null}
          {!notice ? (
            <Button variant="secondary" onClick={() => setMode('void')}>
              {published ? 'Solicitar anulação da carteira' : 'Anular carteira e upload'}
            </Button>
          ) : null}
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
          <p className="text-body-md">
            {mode === 'return'
              ? 'O pedido de aprovação será cancelado e a carteira volta para os ajustes.'
              : published
                ? 'A carteira publicada só é retirada do histórico depois que outra pessoa aprovar.'
                : 'A carteira e o arquivo enviado deixam de valer. Depois, é possível enviar um novo XML.'}
          </p>
          <Field label="Motivo">
            <TextArea name="motivo" required maxLength={2000} rows={2} />
          </Field>
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              variant={mode === 'void' ? 'destructive' : 'primary'}
              disabled={busy}
            >
              {busy
                ? 'Processando…'
                : mode === 'return'
                  ? 'Confirmar volta'
                  : published
                    ? 'Enviar pedido de anulação'
                    : 'Confirmar anulação'}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setMode(null);
                setError('');
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </PanelSection>
  );
}
