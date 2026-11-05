'use client';

import { RotateCw } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FileDetail, FilePosition } from '../schemas/ingestion.schemas';
import { getFile, reprocessFile } from '../services/ingestion.service';
import {
  CLASS_MATCH_LABELS,
  label,
  RUN_STATUS_LABELS,
  RUN_TRIGGER_LABELS,
  SOURCE_LABELS,
} from '../types/ingestion.types';
import { formatBytes, formatInstant } from '../utils/ingestionQuery';

import { CheckTable, FindingList } from './FindingList';

/** A chave leva a versão (`id#n`): reprocessar muda a versão e recarrega. */
const loadFile = (key: string) => getFile(key.split('#')[0]);

function PositionCard({
  position,
  onOpenLines,
}: {
  position: FilePosition;
  onOpenLines: (id: string) => void;
}) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border border-hairline p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-heading-md text-ink-heading">
            {position.nome_no_arquivo ?? formatCnpj(position.fundo_cnpj)}
          </h4>
          <p className="tnum text-caption text-ink-mute">
            {formatCnpj(position.fundo_cnpj)} · {position.isin_header ?? 'sem ISIN'} ·{' '}
            {formatDate(position.data)}
          </p>
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {position.situacao === 'pendente' ? (
            <span className="text-caption font-semibold text-overdue">Pendente</span>
          ) : (
            <span className="text-caption text-success">Publicada</span>
          )}
          {position.reconstrucao ? <Pill tone="gold">reconstrução</Pill> : null}
          {position.vigente ? null : <Pill>versão anterior</Pill>}
        </span>
      </header>

      <FactList
        items={[
          ['Fonte', label(SOURCE_LABELS, position.fonte)],
          ['Classe', label(CLASS_MATCH_LABELS, position.classe_casada_por)],
          [
            'PL',
            <span key="pl" className="tnum">
              {formatCurrency(position.pl)}
            </span>,
          ],
          [
            'Cota',
            <span key="cota" className="tnum">
              {formatNumber(position.cota, 8)}
            </span>,
          ],
          [
            'Quantidade de cotas',
            <span key="q" className="tnum">
              {formatNumber(position.quantidade_de_cotas, 8)}
            </span>,
          ],
          [
            'Linhas e provisões',
            <span key="l" className="tnum">
              {formatNumber(position.linhas)} linhas · {formatNumber(position.provisoes)} provisões
            </span>,
          ],
          [
            'Conciliação',
            position.concilia ? (
              <span key="c" className="text-success">
                Concilia
              </span>
            ) : (
              <span key="c" className="text-overdue">
                Não concilia (o dia entra marcado)
              </span>
            ),
          ],
        ]}
      />

      <CheckTable checks={position.conferencias} />
      <FindingList findings={position.achados} />

      <div>
        <Button variant="ghost" size="sm" onClick={() => onOpenLines(position.id)}>
          Ver as {formatNumber(position.linhas)} linhas
        </Button>
      </div>
    </article>
  );
}

function DetailBody({
  file,
  onOpenLines,
}: {
  file: FileDetail;
  onOpenLines: (id: string) => void;
}) {
  const [lastRun] = file.execucoes;
  return (
    <div className="flex flex-col gap-8">
      <PanelSection title="Arquivo bruto">
        <FactList
          items={[
            [
              'Recebido em',
              <span key="r" className="tnum">
                {formatInstant(file.recebido_em)}
              </span>,
            ],
            [
              'Tamanho',
              <span key="t" className="tnum">
                {formatBytes(file.tamanho_bytes)}
              </span>,
            ],
            [
              'SHA-256',
              <span key="h" className="tnum break-all text-caption">
                {file.sha256}
              </span>,
            ],
            ['Gerado por', lastRun?.gerador ?? null],
          ]}
        />
      </PanelSection>

      <PanelSection title={`Carteiras da última leitura (${formatNumber(file.carteiras_total)})`}>
        {file.carteiras_total > file.carteiras.length ? (
          <p className="mb-3 text-body-md text-ink-mute">
            Mostrando as {formatNumber(file.carteiras.length)} mais recentes. As demais ficam
            guardadas e entram nas telas de carteira.
          </p>
        ) : null}
        {file.carteiras.length === 0 ? (
          <p className="text-body-md text-ink-mute">
            Nenhuma carteira: o leitor não aceitou o arquivo. Os achados estão na execução abaixo.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {file.carteiras.map((position) => (
              <PositionCard key={position.id} position={position} onOpenLines={onOpenLines} />
            ))}
          </div>
        )}
      </PanelSection>

      <PanelSection title="Execuções do leitor">
        <ol className="flex flex-col gap-4">
          {file.execucoes.map((run) => (
            <li key={run.id} className="flex flex-col gap-2 border-l-2 border-hairline pl-3">
              <span className="flex flex-wrap items-baseline gap-2 text-body-md">
                <span className="text-ink">{label(RUN_STATUS_LABELS, run.situacao)}</span>
                <span className="text-caption text-ink-mute">
                  {label(RUN_TRIGGER_LABELS, run.motivo)} · leitor {run.versao_do_leitor} ·{' '}
                  <span className="tnum">{formatInstant(run.iniciada_em)}</span>
                </span>
              </span>
              <FindingList findings={run.achados} />
            </li>
          ))}
        </ol>
      </PanelSection>
    </div>
  );
}

export interface FileDetailPanelProps {
  id: string | null;
  version: number;
  fallbackTitle?: string;
  onClose: () => void;
  onOpenLines: (positionId: string) => void;
  onReprocessed: () => void;
  /** O papel ativo pode reprocessar (capacidade `enviar_arquivo`). */
  canReprocess: boolean;
}

/**
 * O arquivo aberto sobre a lista: o bruto (hash, tamanho, gerador), as carteiras da última
 * leitura com conferências e achados, e todas as execuções. "Reprocessar" lê de novo o mesmo
 * bruto com o leitor e o cadastro de agora.
 */
export function FileDetailPanel({
  id,
  version,
  fallbackTitle,
  onClose,
  onOpenLines,
  onReprocessed,
  canReprocess,
}: FileDetailPanelProps) {
  const remote = useRemote(id ? `${id}#${version}` : null, loadFile);
  const [reprocess, setReprocess] = useState<
    { status: 'idle' } | { status: 'running' } | { status: 'error'; message: string }
  >({ status: 'idle' });

  if (!id || !remote) return null;
  const title = remote.status === 'ready' ? remote.data.nome : (fallbackTitle ?? 'Arquivo');

  const run = async () => {
    setReprocess({ status: 'running' });
    try {
      await reprocessFile(id);
      setReprocess({ status: 'idle' });
      onReprocessed();
    } catch (error) {
      setReprocess({
        status: 'error',
        message: error instanceof Error ? error.message : 'Não foi possível reprocessar.',
      });
    }
  };

  return (
    <SidePanel
      title={title}
      open
      onClose={onClose}
      footer={
        canReprocess ? (
          <div className="flex flex-col items-end gap-2">
            {reprocess.status === 'error' ? (
              <p role="alert" className="text-body-md text-destructive">
                {reprocess.message}
              </p>
            ) : null}
            <Button
              variant="secondary"
              icon={<RotateCw size={16} aria-hidden="true" />}
              onClick={run}
              disabled={reprocess.status === 'running' || remote.status !== 'ready'}
            >
              {reprocess.status === 'running' ? 'Reprocessando…' : 'Reprocessar'}
            </Button>
          </div>
        ) : null
      }
    >
      {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote.status === 'ready' ? (
        <DetailBody file={remote.data} onOpenLines={onOpenLines} />
      ) : null}
    </SidePanel>
  );
}
