'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Field, TextArea } from '@/shared/components/ui/Field';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { formatDate } from '@/shared/utils/format';

import type { Occurrence } from '../schemas/agenda.schemas';
import { closeOccurrence, downloadDocument, stopSeries } from '../services/agenda.service';

export const OCCURRENCE_STATUS = (occurrence: Pick<Occurrence, 'situacao' | 'atrasada'>) =>
  occurrence.atrasada
    ? 'Atrasada'
    : { pendente: 'Pendente', cumprida: 'Finalizada', cancelada: 'Cancelada' }[occurrence.situacao];

/** Baixa o arquivo pela API (com o cookie) e entrega ao navegador. */
async function saveFile(id: string, name: string) {
  const blob = await downloadDocument(id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export interface OccurrencePanelProps {
  occurrence: Occurrence;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
  onAttach: () => void;
}

/**
 * A ocorrência: o que vence, quando abre na fila, a evidência e o fechamento. Finalizar não exige
 * evidência, e anexar evidência não finaliza: são dois atos (pacote atividades, regra 9). O
 * "Cumprida" da lista passou a "Finalizada" (27/11/2026); o código da API segue `cumprida`.
 */
export function OccurrencePanel({
  occurrence,
  canManage,
  onClose,
  onChanged,
  onAttach,
}: OccurrencePanelProps) {
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const series = occurrence.obrigacao;
  const pending = occurrence.situacao === 'pendente';

  const run = async (action: () => Promise<void>, needsNote: string | null) => {
    if (needsNote && !note.trim()) {
      setState({ busy: false, error: needsNote });
      return;
    }
    setState({ busy: true, error: null });
    try {
      await action();
      setState({ busy: false, error: null });
      onChanged();
    } catch (error) {
      setState({ busy: false, error: error instanceof Error ? error.message : 'A ação falhou.' });
    }
  };

  return (
    <SidePanel
      title={series.titulo}
      open
      onClose={onClose}
      footer={
        canManage ? (
          <div className="flex flex-col gap-3">
            {pending ? (
              <Field
                label="Observação"
                hint="Obrigatória para cancelar a ocorrência ou encerrar a série."
              >
                <TextArea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
              </Field>
            ) : null}
            {state.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {state.error}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              {pending && !series.encerrada_em && series.regra.unidade ? (
                <Button
                  variant="ghost"
                  disabled={state.busy}
                  onClick={() =>
                    void run(
                      () => stopSeries(series.id, note.trim()),
                      'Diga por que a série está sendo encerrada.'
                    )
                  }
                >
                  Encerrar a série
                </Button>
              ) : null}
              {pending ? (
                <Button
                  disabled={state.busy}
                  onClick={() =>
                    void run(
                      () => closeOccurrence(occurrence.id, 'cancelada', note.trim()),
                      'Diga por que a ocorrência está sendo cancelada.'
                    )
                  }
                >
                  Cancelar ocorrência
                </Button>
              ) : null}
              <Button disabled={state.busy} onClick={onAttach}>
                Anexar evidência
              </Button>
              {pending ? (
                <Button
                  variant="primary"
                  disabled={state.busy}
                  onClick={() =>
                    void run(
                      () => closeOccurrence(occurrence.id, 'cumprida', note.trim() || null),
                      null
                    )
                  }
                >
                  Finalizar
                </Button>
              ) : null}
            </div>
          </div>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <PanelSection title="O vencimento">
          <FactList
            items={[
              ['Fundo', series.fundo_nome],
              ['Categoria', series.categoria_nome],
              [
                'Vence em',
                <span key="v" className={occurrence.atrasada ? 'tnum text-overdue' : 'tnum'}>
                  {formatDate(occurrence.vencimento)}
                </span>,
              ],
              ['Situação', OCCURRENCE_STATUS(occurrence)],
              ['Repetição', series.regra.descricao],
              ['Área dona', series.area_nome],
              [
                'Abre na fila em',
                <span key="a" className="tnum">
                  {formatDate(occurrence.abre_na_fila_em)} ({series.antecedencia_dias_uteis} dias
                  úteis antes)
                </span>,
              ],
              [
                'Atividade na fila',
                occurrence.item_fila_id ? (
                  <Link
                    key="f"
                    className="text-primary underline-offset-2 hover:underline"
                    href={`/atividades/filas?visao=abertos&area=${series.area}&item=${occurrence.item_fila_id}`}
                  >
                    Abrir a atividade
                  </Link>
                ) : (
                  'Ainda não abriu'
                ),
              ],
              ['Origem', series.origem === 'sistema_anterior' ? 'Sistema anterior' : null],
            ]}
          />
          {series.observacoes ? (
            <p className="text-body-md whitespace-pre-line text-ink-secondary">
              {series.observacoes}
            </p>
          ) : null}
        </PanelSection>

        <PanelSection title="Evidência">
          {occurrence.evidencias.length === 0 ? (
            <p className="text-body-md text-ink-mute">Nenhum documento ligado a este vencimento.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {occurrence.evidencias.map((evidence) => (
                <li
                  key={evidence.id}
                  className="flex items-center justify-between gap-3 border-l-2 border-hairline pl-3"
                >
                  <span className="text-body-md text-ink">{evidence.titulo}</span>
                  {evidence.arquivo ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void run(() => saveFile(evidence.id, evidence.arquivo ?? 'documento'), null)
                      }
                    >
                      Baixar
                    </Button>
                  ) : (
                    <span className="text-caption text-ink-mute">sem arquivo</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PanelSection>

        {!pending ? (
          <PanelSection title="O fechamento">
            <FactList
              items={[
                ['Situação', OCCURRENCE_STATUS(occurrence)],
                ['Por', occurrence.fechada_por],
                [
                  'Em',
                  occurrence.fechada_em ? (
                    <span key="e" className="tnum">
                      {new Date(occurrence.fechada_em).toLocaleDateString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                      })}
                    </span>
                  ) : null,
                ],
                ['Observação', occurrence.observacao],
              ]}
            />
          </PanelSection>
        ) : null}
      </div>
    </SidePanel>
  );
}
