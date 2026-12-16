'use client';

import { Button } from '@/shared/components/ui/Button';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { Pill } from '@/shared/components/ui/Pill';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { FileDetail, FilePosition } from '../schemas/ingestion.schemas';
import { getFile } from '../services/ingestion.service';
import {
  CLASS_MATCH_LABELS,
  label,
  RUN_STATUS_LABELS,
  RUN_TRIGGER_LABELS,
  SOURCE_LABELS,
} from '../types/ingestion.types';
import { formatBytes, formatInstant } from '../utils/ingestionQuery';

import { CheckTable, FindingList } from './FindingList';
import { ValidationStatus } from './ValidationStatus';

/** A versão atualiza o detalhe após um envio. */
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
          <ValidationStatus
            state={
              position.situacao === 'pendente' || !position.concilia
                ? 'attention'
                : position.achados.length > 0 || position.conferencias.some((check) => !check.fecha)
                  ? 'warning'
                  : 'valid'
            }
          />
          {position.reconstrucao ? <Pill tone="gold">Histórico importado</Pill> : null}
          {position.vigente ? null : <Pill>versão anterior</Pill>}
        </span>
      </header>

      <FactList
        items={[
          ['Fonte', label(SOURCE_LABELS, position.fonte)],
          ['Subclasse', label(CLASS_MATCH_LABELS, position.classe_casada_por)],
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
        ]}
      />

      <FindingList findings={position.achados} />
      {position.conferencias.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-body-md text-primary">Ver verificações</summary>
          <div className="mt-3">
            <CheckTable checks={position.conferencias} />
          </div>
        </details>
      ) : null}

      <div>
        <Button variant="ghost" size="sm" onClick={() => onOpenLines(position.id)}>
          Ver ativos e provisões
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
      <PanelSection title="Carteiras do arquivo">
        {file.carteiras_total > file.carteiras.length ? (
          <p className="tnum mb-3 text-body-md text-ink-secondary">
            Mostrando as {formatNumber(file.carteiras.length)} mais recentes. Para consultar outras
            datas, abra a aba Carteira na página do fundo.
          </p>
        ) : null}
        {file.carteiras.length === 0 ? (
          <p className="text-body-md text-ink-secondary">Este arquivo não gerou carteiras.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {file.carteiras.map((position) => (
              <PositionCard key={position.id} position={position} onOpenLines={onOpenLines} />
            ))}
          </div>
        )}
        <FindingList findings={lastRun?.achados ?? []} />
      </PanelSection>

      <details>
        <summary className="cursor-pointer text-body-md text-primary">
          Informações do arquivo
        </summary>
        <div className="mt-3">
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
        </div>
      </details>

      <details>
        <summary className="cursor-pointer text-body-md text-primary">
          Histórico de validações
        </summary>
        <ol className="mt-3 flex flex-col gap-4">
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
      </details>
    </div>
  );
}

export interface FileDetailPanelProps {
  id: string | null;
  version: number;
  fallbackTitle?: string;
  onClose: () => void;
  onOpenLines: (positionId: string) => void;
}

export function FileDetailPanel({
  id,
  version,
  fallbackTitle,
  onClose,
  onOpenLines,
}: FileDetailPanelProps) {
  const remote = useRemote(id ? `${id}#${version}` : null, loadFile);

  if (!id || !remote) return null;
  const title = remote.status === 'ready' ? remote.data.nome : (fallbackTitle ?? 'Arquivo');

  return (
    <SidePanel title={title} open onClose={onClose}>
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
