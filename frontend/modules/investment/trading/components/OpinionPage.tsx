'use client';

import Link from 'next/link';
import { useState } from 'react';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { FactList } from '@/shared/components/ui/FactList';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { RichTextEditor } from '@/shared/components/ui/RichTextEditor';
import { RichTextView } from '@/shared/components/ui/RichTextView';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { isRichTextEmpty } from '@/shared/lib/richText';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

import type { OpinionDetail } from '../schemas/trading.schemas';
import { cancelOpinion, getOpinion, saveOpinion, signOpinion } from '../services/trading.service';

const load = (key: string) => getOpinion(key.split('|')[0]);

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Não foi possível salvar o parecer.';

function OriginFacts({ opinion }: { opinion: OpinionDetail }) {
  return (
    <FactList
      items={[
        ['Fundo', opinion.fundo_nome],
        [
          'Origem',
          opinion.operacao ? (
            <Link
              key="o"
              className="text-primary underline"
              href={`/operacao/trading/operacoes/${opinion.operacao.id}`}
            >
              Operação: {opinion.operacao.lado_nome} {opinion.operacao.ativo}
            </Link>
          ) : opinion.boleta ? (
            `Boleta: ${opinion.boleta.descricao}`
          ) : (
            'Parecer avulso'
          ),
        ],
        [
          'Pedido por',
          <span key="p" className="tnum">
            {opinion.solicitado_por ?? 'Sem autor'} ·{' '}
            {formatDate(opinion.solicitado_em.slice(0, 10))}
          </span>,
        ],
        ['O que avaliar', opinion.pedido ?? '—'],
      ]}
    />
  );
}

function CancelOpinion({ id, onDone }: { id: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Cancelar pedido
      </Button>
      {open ? (
        <ActionModal
          title="Cancelar o pedido de parecer"
          submitLabel="Cancelar pedido"
          onSubmit={() => cancelOpinion(id, requireReason(reason))}
          onDone={onDone}
          onClose={() => setOpen(false)}
        >
          <p className="text-body-md text-ink-secondary">
            O pedido não é apagado: fica como cancelado, com o motivo.
          </p>
          <Field label="Motivo">
            <TextArea
              rows={3}
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </ActionModal>
      ) : null}
    </>
  );
}

function Drafting({ opinion, onChanged }: { opinion: OpinionDetail; onChanged: () => void }) {
  const [content, setContent] = useState<string | null>(opinion.conteudo);
  const [state, setState] = useState<{ busy: boolean; error: string | null; saved: boolean }>({
    busy: false,
    error: null,
    saved: false,
  });

  const save = async (): Promise<boolean> => {
    setState({ busy: true, error: null, saved: false });
    try {
      await saveOpinion(opinion.id, { conteudo: content });
      setState({ busy: false, error: null, saved: true });
      return true;
    } catch (error) {
      setState({ busy: false, error: errorText(error), saved: false });
      return false;
    }
  };

  const sign = async () => {
    if (!(await save())) return;
    setState({ busy: true, error: null, saved: false });
    try {
      await signOpinion(opinion.id);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: errorText(error), saved: false });
    }
  };

  return (
    <Card
      title="O parecer"
      description="Texto livre: parágrafos, tabelas, fórmulas, imagens e símbolos. Assinado, o parecer não muda."
    >
      <div className="flex flex-col gap-4">
        <RichTextEditor label="Texto do parecer" value={content} onChange={setContent} />
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.saved ? (
          <p role="status" className="text-body-md text-ink-secondary">
            Rascunho salvo.
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button
            variant="secondary"
            disabled={state.busy}
            onClick={() => void save().then((ok) => ok && onChanged())}
          >
            Salvar rascunho
          </Button>
          <Button
            variant="primary"
            disabled={state.busy || isRichTextEmpty(content)}
            onClick={() => void sign()}
          >
            Assinar parecer
          </Button>
        </div>
      </div>
    </Card>
  );
}

/**
 * Operação › Trading › Comitê e Pareceres › Parecer do gestor: um documento livre, escrito e
 * assinado só pelo gestor. Quem solicita acompanha e pode cancelar o pedido enquanto não há
 * assinatura. Assinado, o parecer não muda e pode ser impresso ou salvo em PDF.
 */
export function OpinionPage({
  id,
  canSign,
  canRequest,
}: {
  id: string;
  canSign: boolean;
  canRequest: boolean;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}|${version}`, load);

  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const opinion = remote.data;
  const requested = opinion.situacao === 'solicitado';
  const signed = opinion.situacao === 'assinado';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={opinion.titulo}
        question={`Parecer do gestor · ${opinion.fundo_nome}`}
        badges={<Pill tone={requested ? 'gold' : undefined}>{opinion.situacao_nome}</Pill>}
        actions={
          <div className="flex gap-2 print:hidden">
            {requested && canRequest ? (
              <CancelOpinion id={opinion.id} onDone={() => setVersion((v) => v + 1)} />
            ) : null}
            {signed ? (
              <Button variant="primary" onClick={() => window.print()}>
                Gerar PDF
              </Button>
            ) : null}
          </div>
        }
      />

      <Card title="O pedido">
        <OriginFacts opinion={opinion} />
      </Card>

      {requested && canSign ? (
        <Drafting key={version} opinion={opinion} onChanged={() => setVersion((v) => v + 1)} />
      ) : null}
      {requested && !canSign ? (
        <p className="text-body-md text-ink-secondary">
          O parecer aguarda o gestor: só ele escreve e assina.
          {opinion.tem_texto ? ' Já há um rascunho salvo.' : ''}
        </p>
      ) : null}

      {signed ? (
        <Card title="Parecer do gestor">
          <RichTextView value={opinion.conteudo} />
          <p className="mt-6 border-t border-hairline pt-3 text-body-md text-ink">
            Assinado por {opinion.assinado_por ?? '—'}
            {opinion.assinado_em ? (
              <span className="tnum"> em {formatDate(opinion.assinado_em.slice(0, 10))}</span>
            ) : null}
            .
          </p>
        </Card>
      ) : null}

      {opinion.situacao === 'cancelado' ? (
        <p className="text-body-md text-ink-secondary">
          Pedido cancelado por {opinion.cancelado_por ?? '—'}
          {opinion.cancelado_em ? (
            <span className="tnum"> em {formatDate(opinion.cancelado_em.slice(0, 10))}</span>
          ) : null}
          : {opinion.motivo_cancelamento ?? '—'}
        </p>
      ) : null}
    </div>
  );
}
