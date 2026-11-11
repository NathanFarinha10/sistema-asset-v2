'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { CATEGORY_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';

import type { IssuerDetail, IssuerHistory, IssuerOptions } from '../schemas/issuer.schemas';
import {
  endIssuer,
  getIssuer,
  getIssuerHistory,
  listIssuerInstruments,
} from '../services/issuer.service';

import { IssuerFormModal } from './IssuerFormModal';

const NAME_SOURCE_LABELS: Record<string, string> = {
  sistema_anterior: 'Sistema anterior',
  'cadastro de fundos': 'Cadastro de fundos (fundo da casa)',
  'prestador de fundo': 'Cabeçalho da carteira (prestador de um fundo)',
  manual: 'Manual',
};

const instant = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/** A chave leva o id, o contexto (`data`, `conhecido`) e a versão: `<id>?<query>#<n>`. */
const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('#')[0].split('?');
  return getIssuer(id, new URLSearchParams(query));
};
const loadHistory = (key: string) => getIssuerHistory(key.split('#')[0]);

/** A chave leva o CNPJ e o contexto: `<cnpj>?<query>`. */
const loadInstruments = (key: string) => {
  const [cnpj, query = ''] = key.split('?');
  return listIssuerInstruments(cnpj, new URLSearchParams(query));
};

function IssuerInstrumentList({ cnpj, contextQuery }: { cnpj: string; contextQuery: string }) {
  const remote = useRemote(`${cnpj}?${contextQuery}`, loadInstruments);
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="table" rows={3} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  return (
    <DataTable
      caption="Papéis do emissor"
      rows={remote.data.instrumentos}
      getRowKey={(row) => row.id}
      maxHeight={320}
      emptyMessage="Nenhum papel deste emissor no cadastro nesta data."
      columns={[
        { key: 'nome', header: 'Papel', render: (row) => row.nome },
        {
          key: 'categoria',
          header: 'Categoria',
          render: (row) => vocabularyLabel(CATEGORY_LABELS, row.categoria),
        },
        {
          key: 'id',
          header: 'Código',
          render: (row) => {
            const code = row.identificadores.find((i) => i.tipo !== 'rotulo_fonte');
            return code ? <span className="tnum">{code.valor}</span> : null;
          },
        },
      ]}
    />
  );
}

function HistorySection({ history }: { history: IssuerHistory['historico'] }) {
  return (
    <PanelSection title="Histórico">
      <ol className="flex flex-col gap-3">
        {history.map((version, index) => (
          <li
            key={`${version.conhecido_desde}|${version.vigente_desde ?? ''}|${index}`}
            className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
          >
            <span className="text-body-md text-ink">
              {[
                version.nome ?? 'Sem nome',
                version.grupo ? `grupo ${version.grupo}` : 'sem grupo',
                version.setor,
                version.rating_publico
                  ? `${version.rating_publico} (${version.rating_agencia ?? '—'})`
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              {version.conhecido_ate ? <span className="text-ink-mute"> (substituída)</span> : null}
            </span>
            <span className="tnum text-caption text-ink-mute">
              Valeu de {formatDate(version.vigente_desde)} a{' '}
              {version.vigente_ate ? formatDate(version.vigente_ate) : 'hoje'}
            </span>
            <span className="text-caption text-ink-mute">
              Registrado por {version.por ?? 'carga inicial'} em{' '}
              <span className="tnum">{instant(version.conhecido_desde)}</span>
            </span>
          </li>
        ))}
      </ol>
    </PanelSection>
  );
}

function DetailBody({
  issuer,
  history,
  contextQuery,
}: {
  issuer: IssuerDetail;
  history: IssuerHistory | null;
  contextQuery: string;
}) {
  return (
    <div className="flex flex-col gap-8">
      <PendencyTags labels={issuer.pendencias.map(() => 'Sem nome')} />
      <PanelSection title="Quem é">
        <FactList
          items={[
            [
              'CNPJ',
              <span key="cnpj" className="tnum">
                {formatCnpj(issuer.cnpj)}
              </span>,
            ],
            ['Nome', issuer.nome],
            [
              'Origem do nome',
              issuer.origem_do_nome
                ? (NAME_SOURCE_LABELS[issuer.origem_do_nome] ?? issuer.origem_do_nome)
                : null,
            ],
            ['Fundo da casa', issuer.fundo_da_casa_id ? 'Sim' : 'Não'],
            ['Grupo econômico', issuer.grupo?.nome ?? null],
            ['Setor', issuer.setor?.nome ?? null],
            [
              'Rating público',
              issuer.rating_publico ? (
                <span key="r">
                  <span className="tnum">{issuer.rating_publico}</span> · {issuer.rating_agencia} ·{' '}
                  <span className="tnum">{formatDate(issuer.rating_data)}</span>
                </span>
              ) : null,
            ],
            [
              'Vigente desde',
              <span key="v" className="tnum">
                {formatDate(issuer.vigente_desde)}
              </span>,
            ],
          ]}
        />
        {!issuer.nome ? (
          <p className="text-caption text-ink-mute">
            Só o CNPJ é conhecido. O nome é o da Receita ou da CVM: preencha pela edição.
          </p>
        ) : null}
      </PanelSection>
      <PanelSection title="Papéis do emissor">
        <IssuerInstrumentList cnpj={issuer.cnpj} contextQuery={contextQuery} />
      </PanelSection>
      {history ? <HistorySection history={history.historico} /> : null}
    </div>
  );
}

export interface IssuerDetailPanelProps {
  id: string | null;
  contextQuery: string;
  fallbackTitle?: string;
  /** Editar o cadastro (`editar_cadastro`). */
  canEdit: boolean;
  /** Os grupos e os setores, para a edição. */
  options: IssuerOptions | null;
  onClose: () => void;
  /** O cadastro mudou: a lista e os grupos recarregam. */
  onChanged: () => void;
}

/** O emissor aberto sobre a lista: quem é, o grupo, o setor, o rating, os papéis e o histórico. */
export function IssuerDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  canEdit,
  options,
  onClose,
  onChanged,
}: IssuerDetailPanelProps) {
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [ending, setEnding] = useState<{ confirm: boolean; error: string | null }>({
    confirm: false,
    error: null,
  });
  const remote = useRemote(id ? `${id}?${contextQuery}#${version}` : null, loadDetail);
  const history = useRemote(id ? `${id}#${version}` : null, loadHistory);
  if (!id || !remote) return null;

  const issuer = remote.status === 'ready' ? remote.data : null;
  const record = history?.status === 'ready' ? history.data : null;
  const end = async () => {
    if (!ending.confirm) {
      setEnding({ confirm: true, error: null });
      return;
    }
    try {
      await endIssuer(id);
      setEnding({ confirm: false, error: null });
      onChanged();
      onClose();
    } catch (error) {
      setEnding({
        confirm: false,
        error: error instanceof Error ? error.message : 'O emissor não foi encerrado.',
      });
    }
  };

  return (
    <>
      <SidePanel
        title={
          issuer
            ? (issuer.nome ?? formatCnpj(issuer.cnpj) ?? 'Emissor')
            : (fallbackTitle ?? 'Emissor')
        }
        open
        onClose={onClose}
        footer={
          canEdit && issuer ? (
            <div className="flex flex-col gap-2">
              {ending.error ? (
                <p role="alert" className="text-body-md text-destructive">
                  {ending.error}
                </p>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                {record?.criado_a_mao ? (
                  <Button
                    variant={ending.confirm ? 'destructive' : 'ghost'}
                    onClick={() => void end()}
                  >
                    {ending.confirm ? 'Confirmar: encerrar o emissor' : 'Encerrar emissor'}
                  </Button>
                ) : null}
                <Button variant="primary" disabled={!options} onClick={() => setEditing(true)}>
                  Editar
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
        {remote.status === 'error' ? (
          <ErrorState code={remote.code}>{remote.message}</ErrorState>
        ) : null}
        {issuer ? (
          <DetailBody issuer={issuer} history={record} contextQuery={contextQuery} />
        ) : null}
      </SidePanel>
      {editing && issuer && options ? (
        <IssuerFormModal
          issuer={issuer}
          options={options}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setVersion((v) => v + 1);
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}
