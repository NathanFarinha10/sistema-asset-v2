'use client';

import { DataTable } from '@/shared/components/ui/DataTable';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { PendencyTags } from '@/shared/components/ui/PendencyTags';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCnpj, formatDate } from '@/shared/utils/format';

import type { IssuerDetail } from '../schemas/issuer.schemas';
import { getIssuer, listIssuerInstruments } from '../services/issuer.service';

const NAME_SOURCE_LABELS: Record<string, string> = {
  sistema_anterior: 'Sistema anterior',
  'cadastro de fundos': 'Cadastro de fundos (fundo da casa)',
  'prestador de fundo': 'Cabeçalho da carteira (prestador de um fundo)',
};

const CATEGORY_LABELS: Record<string, string> = {
  cri: 'CRI',
  cra: 'CRA',
  debenture: 'Debênture',
  ccb: 'CCB',
  cci: 'CCI',
  nota_comercial: 'Nota comercial',
  titulo_bancario: 'Título bancário',
  credito_outro: 'Outro crédito',
  cota_fidc: 'Cota de FIDC',
  cota_fii: 'Cota de FII',
  cota_fundo: 'Cota de fundo',
  acao: 'Ação',
  participacao: 'Participação societária',
};

/** A chave leva o id e o contexto (`data`, `conhecido`): `<id>?<query>`. */
const loadDetail = (key: string) => {
  const [id, query = ''] = key.split('?');
  return getIssuer(id, new URLSearchParams(query));
};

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
          render: (row) => CATEGORY_LABELS[row.categoria] ?? row.categoria,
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

function DetailBody({ issuer, contextQuery }: { issuer: IssuerDetail; contextQuery: string }) {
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
            ['Grupo econômico', null],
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
            O sistema anterior só conhecia o CNPJ. O nome virá da Receita ou da CVM.
          </p>
        ) : null}
      </PanelSection>
      <PanelSection title="Papéis do emissor">
        <IssuerInstrumentList cnpj={issuer.cnpj} contextQuery={contextQuery} />
      </PanelSection>
    </div>
  );
}

export interface IssuerDetailPanelProps {
  id: string | null;
  contextQuery: string;
  fallbackTitle?: string;
  onClose: () => void;
}

/** O emissor aberto sobre a lista: quem é e os papéis que ele emitiu. */
export function IssuerDetailPanel({
  id,
  contextQuery,
  fallbackTitle,
  onClose,
}: IssuerDetailPanelProps) {
  const remote = useRemote(id ? `${id}?${contextQuery}` : null, loadDetail);
  if (!id || !remote) return null;
  const title =
    remote.status === 'ready'
      ? (remote.data.nome ?? formatCnpj(remote.data.cnpj) ?? 'Emissor')
      : (fallbackTitle ?? 'Emissor');
  return (
    <SidePanel title={title} open onClose={onClose}>
      {remote.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {remote.status === 'ready' ? (
        <DetailBody issuer={remote.data} contextQuery={contextQuery} />
      ) : null}
    </SidePanel>
  );
}
