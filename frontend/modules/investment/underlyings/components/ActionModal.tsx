'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';

const APPROVALS_ROUTE = '/atividades/aprovacoes';

export interface ActionResult {
  /** Mensagem de sucesso que mantém o modal aberto (por exemplo, "aguarda o segundo olho"). */
  message?: string;
  /** Com `true`, a mensagem leva ao link de Aprovações. */
  approval?: boolean;
}

export interface ActionModalProps {
  title: string;
  subtitle?: string;
  submitLabel: string;
  /** Valida e grava; um `Error` com a mensagem para a pessoa aparece no próprio modal. */
  onSubmit: () => Promise<ActionResult | void>;
  /** A escrita deu certo: a ficha recarrega. */
  onDone: () => void;
  onClose: () => void;
  children: ReactNode;
}

interface State {
  busy: boolean;
  error: string | null;
  result: ActionResult | null;
}

/**
 * O envoltório dos modais de escrita do analista: um botão primário, o erro em `role="alert"` e o
 * resultado. Sem mensagem de sucesso, fecha sozinho; com mensagem, fica aberto para ela ser lida.
 */
export function ActionModal({
  title,
  subtitle,
  submitLabel,
  onSubmit,
  onDone,
  onClose,
  children,
}: ActionModalProps) {
  const [state, setState] = useState<State>({ busy: false, error: null, result: null });

  const submit = async () => {
    setState({ busy: true, error: null, result: null });
    try {
      const result = await onSubmit();
      onDone();
      if (result?.message) {
        setState({ busy: false, error: null, result });
      } else {
        onClose();
      }
    } catch (error) {
      setState({
        busy: false,
        result: null,
        error: error instanceof Error ? error.message : 'A operação não foi concluída.',
      });
    }
  };

  const done = state.result !== null;
  return (
    <Modal
      open
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {done ? 'Fechar' : 'Cancelar'}
          </Button>
          {done ? null : (
            <Button variant="primary" disabled={state.busy} onClick={() => void submit()}>
              {state.busy ? 'Enviando…' : submitLabel}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {done ? null : children}
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.result?.message ? (
          <p role="status" className="text-body-md text-success">
            {state.result.message}{' '}
            {state.result.approval ? (
              <Link
                href={APPROVALS_ROUTE}
                className="text-primary underline-offset-2 hover:underline"
              >
                Abrir Aprovações
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** O motivo: obrigatório em tudo que muda um número, para a decisão poder ser revista. */
export const MIN_REASON = 5;
export function requireReason(text: string): string {
  const reason = text.trim();
  if (reason.length < MIN_REASON) {
    throw new Error(`Diga o motivo (pelo menos ${MIN_REASON} caracteres).`);
  }
  return reason;
}
