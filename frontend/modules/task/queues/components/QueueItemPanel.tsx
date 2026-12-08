'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea } from '@/shared/components/ui/Field';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { cn } from '@/shared/utils/cn';
import { formatDate } from '@/shared/utils/format';

import { taskCodeLabel } from '../utils/taskFilters';

import { DeskTagPicker } from './DeskTagPicker';
import { QueueItemDocuments } from './QueueItemDocuments';

import type { QueueItemDetail } from '../schemas/queue.schemas';
import { actOnItem, getItem, listPeople, stopRecurrence } from '../services/queue.service';
import {
  ACTIONS_NEEDING_COMMENT,
  DETAIL_LABELS,
  EVENT_LABELS,
  label,
  ORIGIN_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type QueueActionName,
} from '../types/queue.types';

/** A chave leva a versão (`id#n`): agir muda a versão e recarrega. */
const loadItem = (key: string) => getItem(key.split('#')[0]);
const loadPeople = () => listPeople();

/**
 * Itens que só andam pelo objeto de origem (a etapa da esteira, a ocorrência da agenda, a
 * atividade do fundo em estruturação, a oportunidade de fundo entregue a uma fila).
 */
const DRIVEN_BY_SOURCE = ['esteira', 'agenda', 'estruturacao', 'oportunidade', 'relacionamento'];
const OPEN_STATUSES = ['aberto', 'em_andamento', 'aguardando_terceiro'];

const repeatText = (recurrence: NonNullable<QueueItemDetail['recorrencia']>) =>
  [
    recurrence.regra.descricao,
    recurrence.fim ? `até ${formatDate(recurrence.fim)}` : null,
    recurrence.encerrada ? 'encerrada' : null,
  ]
    .filter(Boolean)
    .join(' · ');

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** O evento de documento guarda o nome do arquivo: ao anexar em `para`, ao retirar em `de`. */
const documentName = (event: QueueItemDetail['eventos'][number]): string | null => {
  if (event.tipo === 'documento_anexado') return event.para;
  if (event.tipo === 'documento_retirado') return event.de;
  return null;
};

const detailValue = (value: unknown): string => {
  if (value === null || value === undefined) return '—';
  if (Array.isArray(value)) return value.map(detailValue).join(' · ');
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${detailValue(v)}`)
      .join(' · ');
  }
  return String(value);
};

/** As ações que fazem sentido para a situação do item (a API confere quem pode). */
function actionsFor(
  item: QueueItemDetail
): { name: QueueActionName; label: string; primary?: boolean }[] {
  switch (item.situacao) {
    case 'aberto':
      return item.responsavel
        ? [{ name: 'devolver', label: 'Devolver à fila' }]
        : [
            { name: 'puxar', label: 'Puxar', primary: true },
            { name: 'cancelar', label: 'Cancelar' },
          ];
    case 'em_andamento':
      return [
        { name: 'resolver', label: 'Resolver', primary: true },
        { name: 'aguardar', label: 'Aguardar terceiro' },
        { name: 'devolver', label: 'Devolver à fila' },
        { name: 'cancelar', label: 'Cancelar' },
      ];
    case 'aguardando_terceiro':
      return [
        { name: 'retomar', label: 'Retomar', primary: true },
        { name: 'resolver', label: 'Resolver' },
        { name: 'devolver', label: 'Devolver à fila' },
      ];
    default:
      return [{ name: 'reabrir', label: 'Reabrir' }];
  }
}

/**
 * As etiquetas sob o título: a situação, a prioridade e o prazo. O prazo atrasado sai em
 * terracota. É o que se lê primeiro, então não repete na ficha.
 */
function StatusTags({ item }: { item: QueueItemDetail }) {
  return (
    <>
      <span className="tnum text-caption text-ink-mute" title="Código sistêmico da tarefa">
        {taskCodeLabel(item.codigo)}
      </span>
      <Pill>{label(STATUS_LABELS, item.situacao)}</Pill>
      <Pill>Prioridade {label(PRIORITY_LABELS, item.prioridade).toLowerCase()}</Pill>
      {item.prazo ? (
        <Pill tone={item.atrasado ? 'overdue' : 'neutral'}>
          <span className="tnum" title="Prazo contado em dias úteis">
            {item.atrasado ? 'Atrasado · prazo ' : 'Prazo '}
            {formatDate(item.prazo)}
          </span>
        </Pill>
      ) : null}
      {item.mesas.map((desk) => (
        <Pill key={desk.slug} tone="tag">
          {desk.nome}
        </Pill>
      ))}
    </>
  );
}

function Body({
  item,
  open,
  busy,
  onTag,
  onDocumentsChanged,
}: {
  item: QueueItemDetail;
  /** O item está aberto: as mesas se editam. */
  open: boolean;
  busy: boolean;
  onTag: (slugs: string[]) => void;
  /** Anexou ou retirou um documento: a tarefa recarrega. */
  onDocumentsChanged: () => void;
}) {
  const details = Object.entries(item.detalhes);
  // Só entra na ficha o que tem valor: linha com "—" é ruído.
  const facts: [string, ReactNode][] = [
    ['Origem', label(ORIGIN_LABELS, item.origem)],
    ['Sobre', item.assunto.rotulo],
    ['Área', item.area_nome],
    ['Com', item.responsavel?.nome ?? null],
    ['Repete', item.recorrencia ? repeatText(item.recorrencia) : null],
    [
      'Na fila desde',
      item.na_fila_desde ? <span className="tnum">{instant(item.na_fila_desde)}</span> : null,
    ],
  ];
  const known = facts.filter(([, value]) => value !== null && value !== undefined && value !== '');

  return (
    <div className="flex flex-col gap-6">
      {item.descricao ? (
        <p className="text-body-lg whitespace-pre-line text-ink">{item.descricao}</p>
      ) : null}
      {item.onde_resolver ? (
        <p className="text-body-md">
          <Link
            className="text-primary underline-offset-2 hover:underline"
            href={item.onde_resolver}
          >
            {/* O papel sem cadastro abre direto o Novo instrumento, preenchido com a linha. */}
            {item.tipo === 'linha_sem_par' ? 'Cadastrar o instrumento' : 'Abrir onde se resolve'}
          </Link>
        </p>
      ) : null}

      {known.length > 0 ? (
        <div className="rounded-lg bg-canvas-soft px-4 py-3">
          <FactList items={known} />
        </div>
      ) : null}

      {open ? (
        <PanelSection title="Mesas">
          <DeskTagPicker
            value={item.mesas.map((desk) => desk.slug)}
            onChange={onTag}
            disabled={busy}
          />
          <p className="text-caption text-ink-mute">
            Etiqueta para o dashboard por mesa; não muda a fila do item.
          </p>
        </PanelSection>
      ) : null}

      {details.length > 0 ? (
        <PanelSection title="O que não fechou">
          <FactList
            items={details.map(([key, value]) => [
              label(DETAIL_LABELS, key),
              <span key={key} className="break-words">
                {detailValue(value)}
              </span>,
            ])}
          />
        </PanelSection>
      ) : null}

      <QueueItemDocuments
        itemId={item.id}
        documents={item.documentos}
        onChanged={onDocumentsChanged}
      />

      <PanelSection title="Histórico">
        <ol className="ml-1 flex flex-col gap-4 border-l border-hairline pl-5">
          {item.eventos.map((event, i) => (
            <li key={`${event.em}|${i}`} className="relative flex flex-col gap-0.5">
              <span
                aria-hidden
                className={cn(
                  'absolute top-1.5 -left-6 size-2 rounded-full',
                  i === item.eventos.length - 1 ? 'bg-primary' : 'bg-hairline-input'
                )}
              />
              <span className="text-body-md text-ink">
                {label(EVENT_LABELS, event.tipo)}
                {documentName(event) ? `: ${documentName(event)}` : ''}
              </span>
              <span className="text-caption text-ink-mute">
                {event.por?.nome ?? 'Regra (sistema)'} ·{' '}
                <span className="tnum">{instant(event.em)}</span>
              </span>
              {event.comentario ? (
                <span className="text-body-md text-ink-secondary">{event.comentario}</span>
              ) : null}
            </li>
          ))}
        </ol>
      </PanelSection>
    </div>
  );
}

export interface QueueItemPanelProps {
  id: string | null;
  fallbackTitle?: string;
  onClose: () => void;
  /** Algo mudou: a lista recarrega. */
  onChanged: () => void;
}

/**
 * O item aberto sobre a lista: o que é, o que não fechou, onde se resolve, o histórico e as
 * ações da situação. Ações que mudam o rumo (cancelar, reabrir, aguardar) pedem o motivo.
 */
export function QueueItemPanel({ id, fallbackTitle, onClose, onChanged }: QueueItemPanelProps) {
  const [version, setVersion] = useState(0);
  const [comment, setComment] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const [delegateTo, setDelegateTo] = useState('');
  const remote = useRemote(id ? `${id}#${version}` : null, loadItem);
  const people = useRemote(id ? 'pessoas' : null, loadPeople);
  if (!id || !remote) return null;

  const item = remote.status === 'ready' ? remote.data : null;
  const run = async (name: QueueActionName) => {
    if (ACTIONS_NEEDING_COMMENT.includes(name) && !comment.trim()) {
      setState({ busy: false, error: 'Escreva o motivo no campo de comentário.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await actOnItem(id, {
        acao: name,
        ...(name === 'delegar' ? { pessoa_id: delegateTo } : {}),
        ...(comment.trim() ? { comentario: comment.trim() } : {}),
      });
      setComment('');
      setDelegateTo('');
      setState({ busy: false, error: null });
      setVersion((v) => v + 1);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : 'A ação falhou.' });
    }
  };

  /** Troca as etiquetas de mesa do item (a lista inteira); a fila e o responsável não mudam. */
  const tag = async (slugs: string[]) => {
    setState({ busy: true, error: null });
    try {
      await actOnItem(id, { acao: 'etiquetar', mesas: slugs });
      setState({ busy: false, error: null });
      setVersion((v) => v + 1);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : 'A ação falhou.' });
    }
  };

  const stop = async (recurrenceId: string) => {
    setState({ busy: true, error: null });
    try {
      await stopRecurrence(recurrenceId);
      setState({ busy: false, error: null });
      setVersion((v) => v + 1);
      onChanged();
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : 'A ação falhou.' });
    }
  };

  const actions = item
    ? actionsFor(item).filter(
        (action) =>
          !DRIVEN_BY_SOURCE.includes(item.origem) ||
          (action.name !== 'resolver' && action.name !== 'cancelar')
      )
    : [];
  const open = item ? OPEN_STATUSES.includes(item.situacao) : false;
  const recurrence = item?.recorrencia && !item.recorrencia.encerrada ? item.recorrencia : null;
  // Uma só ação principal, à direita; as outras ficam como texto, à esquerda.
  const primary = actions.find((action) => action.primary);
  const others = actions.filter((action) => !action.primary);

  return (
    <SidePanel
      title={item?.titulo ?? fallbackTitle ?? 'Item'}
      subtitle={item ? <StatusTags item={item} /> : undefined}
      open
      onClose={onClose}
      footer={
        item ? (
          <div className="flex w-full flex-col gap-3">
            <Field label="Comentário">
              <TextArea
                rows={2}
                placeholder="Obrigatório para aguardar, cancelar e reabrir"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </Field>
            {open && people?.status === 'ready' ? (
              <div className="flex items-center gap-2">
                <Select
                  aria-label="Delegar a"
                  className="min-w-0 flex-1"
                  value={delegateTo}
                  onChange={(event) => setDelegateTo(event.target.value)}
                >
                  <option value="">Delegar a…</option>
                  {people.data
                    .filter((person) => person.id !== item.responsavel?.id)
                    .map((person) => (
                      <option key={person.id} value={person.id}>
                        {[person.nome, ...person.areas.map((a) => a.nome)].join(' · ')}
                      </option>
                    ))}
                </Select>
                <Button
                  variant="secondary"
                  disabled={state.busy || !delegateTo}
                  onClick={() => run('delegar')}
                >
                  Delegar
                </Button>
              </div>
            ) : null}
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
              <div className="flex flex-wrap items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={state.busy}
                  onClick={() => run('comentar')}
                >
                  Comentar
                </Button>
                {others.map((action) => (
                  <Button
                    key={action.name}
                    variant="ghost"
                    size="sm"
                    disabled={state.busy}
                    onClick={() => run(action.name)}
                  >
                    {action.label}
                  </Button>
                ))}
                {recurrence ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={state.busy}
                    onClick={() => void stop(recurrence.id)}
                  >
                    Encerrar recorrência
                  </Button>
                ) : null}
              </div>
              {primary ? (
                <Button variant="primary" disabled={state.busy} onClick={() => run(primary.name)}>
                  {primary.label}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null
      }
    >
      {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {item ? (
        <Body
          item={item}
          open={open}
          busy={state.busy}
          onTag={(slugs) => void tag(slugs)}
          onDocumentsChanged={() => {
            setVersion((v) => v + 1);
            onChanged();
          }}
        />
      ) : null}
    </SidePanel>
  );
}
