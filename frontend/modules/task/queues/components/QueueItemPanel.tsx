'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, Select, TextArea } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate } from '@/shared/utils/format';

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
 * atividade do fundo em estruturação).
 */
const DRIVEN_BY_SOURCE = ['esteira', 'agenda', 'estruturacao'];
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

function Body({ item }: { item: QueueItemDetail }) {
  const details = Object.entries(item.detalhes);
  return (
    <div className="flex flex-col gap-8">
      <PanelSection title="O item">
        <FactList
          items={[
            ['Origem', label(ORIGIN_LABELS, item.origem)],
            ['Sobre', item.assunto.rotulo],
            ['Área', item.area_nome],
            ['Situação', label(STATUS_LABELS, item.situacao)],
            ['Com', item.responsavel?.nome ?? null],
            ['Prioridade', label(PRIORITY_LABELS, item.prioridade)],
            [
              'Prazo',
              item.prazo ? (
                <span key="p" className={item.atrasado ? 'tnum text-overdue' : 'tnum'}>
                  {formatDate(item.prazo)}
                  {item.atrasado ? ' · atrasado' : ''} (dias úteis)
                </span>
              ) : null,
            ],
            ['Repete', item.recorrencia ? repeatText(item.recorrencia) : null],
            [
              'Na fila desde',
              item.na_fila_desde ? (
                <span key="f" className="tnum">
                  {instant(item.na_fila_desde)}
                </span>
              ) : null,
            ],
          ]}
        />
        {item.descricao ? (
          <p className="mt-3 text-body-md whitespace-pre-line text-ink-secondary">
            {item.descricao}
          </p>
        ) : null}
        {item.onde_resolver ? (
          <p className="mt-3 text-body-md">
            <Link
              className="text-primary underline-offset-2 hover:underline"
              href={item.onde_resolver}
            >
              {/* O papel sem cadastro abre direto o Novo instrumento, preenchido com a linha. */}
              {item.tipo === 'linha_sem_par' ? 'Cadastrar o instrumento' : 'Abrir onde se resolve'}
            </Link>
          </p>
        ) : null}
      </PanelSection>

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

      <PanelSection title="Histórico">
        <ol className="flex flex-col gap-3">
          {item.eventos.map((event, i) => (
            <li
              key={`${event.em}|${i}`}
              className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
            >
              <span className="text-body-md text-ink">{label(EVENT_LABELS, event.tipo)}</span>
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

  return (
    <SidePanel
      title={item?.titulo ?? fallbackTitle ?? 'Item'}
      open
      onClose={onClose}
      footer={
        item ? (
          <div className="flex flex-col gap-3">
            <Field
              label="Comentário"
              hint="Obrigatório para aguardar, cancelar e reabrir; vai para o histórico."
            >
              <TextArea
                rows={2}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </Field>
            {open && people?.status === 'ready' ? (
              <div className="flex items-end gap-2">
                <Field label="Delegar a" className="min-w-0 flex-1">
                  <Select
                    value={delegateTo}
                    onChange={(event) => setDelegateTo(event.target.value)}
                  >
                    <option value="">Escolha a pessoa</option>
                    {people.data
                      .filter((person) => person.id !== item.responsavel?.id)
                      .map((person) => (
                        <option key={person.id} value={person.id}>
                          {[person.nome, ...person.areas.map((a) => a.nome)].join(' · ')}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Button disabled={state.busy || !delegateTo} onClick={() => run('delegar')}>
                  Delegar
                </Button>
              </div>
            ) : null}
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              {recurrence ? (
                <Button
                  variant="ghost"
                  disabled={state.busy}
                  onClick={() => void stop(recurrence.id)}
                >
                  Encerrar recorrência
                </Button>
              ) : null}
              <Button variant="ghost" disabled={state.busy} onClick={() => run('comentar')}>
                Comentar
              </Button>
              {actions.map((action) => (
                <Button
                  key={action.name}
                  variant={action.primary ? 'primary' : 'secondary'}
                  disabled={state.busy}
                  onClick={() => run(action.name)}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null
      }
    >
      {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {item ? <Body item={item} /> : null}
    </SidePanel>
  );
}
