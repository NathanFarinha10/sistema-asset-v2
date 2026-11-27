'use client';

import Link from 'next/link';

import { DataTable } from '@/shared/components/ui/DataTable';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand, type Figure } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { SubTabs, Tabs } from '@/shared/components/ui/Tabs';
import { IDENTIFIER_KIND_LABELS, vocabularyLabel } from '@/shared/config/instruments';
import { entityHref, findEntity, tabsForEntity } from '@/shared/config/navigation';
import { formatCurrency, formatDate, formatMillions, formatNumber } from '@/shared/utils/format';

import { useCreditDetail } from '../hooks/useCreditDetail';
import type { CreditDetail } from '../schemas/credit.schemas';
import {
  attentionOf,
  CREDIT_SUB_TAB_LABELS,
  creditSubTabs,
  defaultCreditSubTab,
  fieldLabel,
  formatPoints,
  formatIssuedMonth,
  formatScore,
  isCreditSubTab,
  isCreditTab,
  pendencyLabel,
  pendencyStatusLabel,
  sourceLabel,
  type CreditTab,
} from '../utils/creditView';

import { CorrectionButton, ReleaseButton, ReverseStageButton } from './CreditActions';
import { CollateralPanel } from './CreditCollateral';
import { DecisionsPanel } from './CreditDecisions';
import { ExecutionPanel, PddPanel, ProvisionSimulator } from './CreditRisk';

interface Editable {
  /** Quem tem `gerir_credito` escreve; os outros só leem. */
  canManage: boolean;
  /** Depois de uma escrita a ficha recarrega, já com o motor reexecutado. */
  onChanged: () => void;
}

const ratingLabel = (detail: CreditDetail) => detail.avaliacao?.rating.publicado ?? '—';

/** A ficha da CCI com o que a leitura já sabe: a lista de "a olhar" sai das mesmas regras da lista. */
function toRow(detail: CreditDetail) {
  return { ...detail.lastro, avaliacao: detail.avaliacao };
}

function Panorama({ detail }: { detail: CreditDetail }) {
  const credit = detail.lastro;
  const assessment = detail.avaliacao;
  const attention = attentionOf(toRow(detail));
  return (
    <div className="flex flex-col gap-6">
      {attention.length > 0 || detail.pendencias.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas p-4">
          <h3 className="text-heading-md text-ink-heading">A olhar</h3>
          <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
            {attention.map((message) => (
              <li key={message}>{message}</li>
            ))}
            {detail.pendencias.length > 0 ? (
              <li>
                <span className="tnum font-medium text-ink">
                  {formatNumber(detail.pendencias.length)}
                </span>{' '}
                pendência(s) aberta(s) na fila da mesa de crédito. Estão na aba Governança.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
      <PanelSection title="Condições">
        <FactList
          items={[
            ['Devedor', credit.devedor],
            ['Documento do devedor', credit.documento_devedor],
            ['Veículo', credit.veiculo?.nome],
            ['Taxa', credit.taxa !== null ? `${formatNumber(credit.taxa, 2)}% a.a.` : null],
            ['Indexador', credit.indexador],
            [
              'Duration',
              credit.duration !== null ? `${formatNumber(credit.duration, 2)} anos` : null,
            ],
            ['Vencimento', credit.vencimento ? formatDate(credit.vencimento) : null],
            ['Emissão', formatIssuedMonth(credit.emissao)],
            [
              'Valor de emissão',
              credit.valor_emissao !== null ? formatCurrency(credit.valor_emissao) : null,
            ],
            ['Amortização', credit.amortizacao],
            ['Finalidade', credit.finalidade],
          ]}
        />
      </PanelSection>
      {assessment ? (
        <p className="text-caption text-ink-mute">
          Rating e provisão da execução do motor de{' '}
          {formatDate(assessment.execucao.data_referencia)} (metodologia{' '}
          {assessment.execucao.metodologia}).
        </p>
      ) : null}
    </div>
  );
}

function Portfolio({
  detail,
  sub,
  canManage,
  onChanged,
}: { detail: CreditDetail; sub: string } & Editable) {
  const credit = detail.lastro;
  if (sub === 'extrato-do-colateral') {
    return <CollateralPanel detail={detail} canManage={canManage} onChanged={onChanged} />;
  }
  if (sub !== 'quem-carrega') return null;
  return (
    <div className="flex flex-col gap-4">
      <DataTable
        caption="Quem carrega este lastro"
        rows={credit.veiculo ? [credit.veiculo] : []}
        getRowKey={(row) => row.nome}
        emptyMessage="Esta CCI não está ligada a um veículo."
        columns={[
          { key: 'veiculo', header: 'Veículo', render: (row) => row.nome },
          {
            key: 'fundo',
            header: 'Fundo da plataforma',
            render: (row) =>
              row.fundo_id ? (
                <Link
                  href={entityHref({ entityType: 'fundo', id: row.fundo_id, tab: 'carteira' })}
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {row.fundo_nome ?? 'Abrir o fundo'}
                </Link>
              ) : (
                <span className="text-overdue">Sem fundo ligado</span>
              ),
          },
          {
            key: 'saldo',
            header: 'Saldo devedor',
            numeric: true,
            render: () => formatCurrency(credit.saldo_devedor),
          },
          {
            key: 'data',
            header: 'Data-base',
            numeric: true,
            render: () => (
              <span className="inline-flex items-center gap-2">
                {formatDate(credit.data_base)}
                <Pill>{sourceLabel(credit.fonte)}</Pill>
              </span>
            ),
          },
        ]}
      />
      <p className="text-caption text-ink-mute">
        O veículo carrega a CCI inteira: a fração que cada fundo detém ainda não é cadastrada.
        {credit.codigos.cetip === null
          ? ' Sem o código CETIP, a CCI não casa com a posição do fundo na carteira do administrador; a servicer ainda não o trouxe.'
          : ''}
      </p>
    </div>
  );
}

function Analysis({ detail, canManage, onChanged }: { detail: CreditDetail } & Editable) {
  const assessment = detail.avaliacao;
  if (!assessment) {
    return (
      <div className="flex flex-col gap-6">
        <EmptyState title="Sem execução do motor para esta CCI">
          O rating é resultado do motor de crédito. Rode o motor para ele aparecer.
        </EmptyState>
        <DecisionsPanel detail={detail} canManage={canManage} onChanged={onChanged} />
      </div>
    );
  }
  const rating = assessment.rating;
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'Rating publicado',
            value: rating.publicado ?? '—',
            context: rating.preliminar ? 'Preliminar: cobertura abaixo do mínimo' : rating.grau,
            status: rating.preliminar ? 'estimated' : undefined,
          },
          {
            label: 'Nota composta',
            value: formatScore(rating.nota),
            context: rating.calculado ? `Calculado: ${rating.calculado}` : 'Nada pôde ser avaliado',
          },
          {
            label: 'Cobertura',
            value: formatPoints(rating.cobertura * 100, 0),
            context: 'Parte do peso que tinha nota',
          },
          {
            label: 'Spread indicativo',
            value: rating.spread_bps !== null ? `${formatNumber(rating.spread_bps)} bps` : '—',
            context: 'Sobre a NTN-B',
          },
        ]}
      />
      {rating.preliminar ? (
        <p className="rounded-md bg-canvas-cream px-4 py-3 text-body-md text-ink">
          O rating é preliminar: só o LTV e os dias de atraso têm nota. O DSCR e os critérios
          qualitativos (garantia, devedor, estrutura) ainda não foram lançados, e o critério sem
          nota sai da conta; não vale zero.
        </p>
      ) : null}
      {rating.comite ? (
        <p className="text-body-md text-ink-secondary">
          Rating do comitê: <span className="font-medium">{rating.comite}</span>. Ele prevalece na
          exibição e não apaga o calculado ({rating.calculado ?? '—'}).
        </p>
      ) : null}
      {rating.tetos.length > 0 ? (
        <PanelSection title="Tetos que limitam o rating">
          <ul className="flex flex-col gap-1 text-body-md text-ink-secondary">
            {rating.tetos.map((cap) => (
              <li key={cap.motivo}>
                <span className="tnum font-medium text-ink">{cap.rating}</span>: {cap.motivo}
              </li>
            ))}
          </ul>
          <p className="text-caption text-ink-mute">
            O teto limita por cima, não é desconto: a nota continua visível, e o rating publicado é
            o menor entre a banda da nota e o teto.
          </p>
        </PanelSection>
      ) : null}
      <PanelSection title="Nota por pilar e critério">
        <DataTable
          caption="Nota por pilar e critério"
          rows={rating.pilares.flatMap((pillar) => [
            { key: pillar.id, level: 0, nome: pillar.nome, peso: pillar.peso, nota: pillar.nota },
            ...pillar.criterios.map((criterion) => ({
              key: `${pillar.id}/${criterion.id}`,
              level: 1,
              nome: criterion.nome,
              peso: criterion.peso,
              nota: criterion.nota,
            })),
          ])}
          getRowKey={(row) => row.key}
          maxHeight={560}
          columns={[
            {
              key: 'nome',
              header: 'Pilar e critério',
              render: (row) => (
                <span className={row.level === 0 ? 'font-medium' : 'pl-4 text-ink-secondary'}>
                  {row.nome}
                </span>
              ),
            },
            {
              key: 'peso',
              header: 'Peso',
              numeric: true,
              render: (row) => formatPoints(row.peso * 100, 0),
            },
            {
              key: 'nota',
              header: 'Nota',
              numeric: true,
              render: (row) =>
                row.nota === null ? (
                  <span className="text-ink-mute">sem nota</span>
                ) : (
                  formatScore(row.nota)
                ),
            },
          ]}
        />
      </PanelSection>
      <p className="text-caption text-ink-mute">
        Metodologia {assessment.execucao.metodologia}. A nota de cada pilar é a média ponderada dos
        critérios que têm nota; a nota composta, a dos pilares que têm nota, com o peso
        redistribuído.
      </p>
      <DecisionsPanel detail={detail} canManage={canManage} onChanged={onChanged} />
    </div>
  );
}

function Governance({ detail, canManage, onChanged }: { detail: CreditDetail } & Editable) {
  return (
    <div className="flex flex-col gap-6">
      <PanelSection title="Pendências abertas">
        <DataTable
          caption="Pendências abertas desta CCI"
          rows={detail.pendencias}
          getRowKey={(row) => row.id}
          emptyMessage="Nenhuma pendência aberta."
          density="comfortable"
          columns={[
            {
              key: 'tipo',
              header: 'O que é',
              render: (row) => (
                <span className="flex flex-col">
                  <span>{pendencyLabel(row.tipo)}</span>
                  <span className="text-caption text-ink-mute">{row.descricao}</span>
                </span>
              ),
            },
            {
              key: 'prazo',
              header: 'Prazo',
              numeric: true,
              render: (row) => formatDate(row.prazo),
            },
            {
              key: 'situacao',
              header: 'Situação',
              render: (row) => pendencyStatusLabel(row.situacao),
            },
          ]}
        />
        <p className="text-caption text-ink-mute">
          A fila de Monitoramento, em Atividades, é onde elas se resolvem (a mesa de crédito é a
          etiqueta).{' '}
          <Link
            href="/atividades/filas?area=monitoramento"
            className="text-primary underline-offset-2 hover:underline"
          >
            Ver pendências
          </Link>
        </p>
      </PanelSection>
      <PanelSection title="Correções do analista">
        {canManage ? (
          <div className="flex justify-end">
            <CorrectionButton creditId={detail.lastro.id} onChanged={onChanged} />
          </div>
        ) : null}
        <DataTable
          caption="Correções do analista sobre a servicer"
          rows={detail.correcoes}
          getRowKey={(row) => row.campo}
          emptyMessage="Nenhum campo corrigido."
          columns={[
            { key: 'campo', header: 'Campo', render: (row) => fieldLabel(row.campo) },
            {
              key: 'valor',
              header: 'Valor fixado',
              numeric: true,
              render: (row) =>
                typeof row.valor === 'number' ? formatNumber(row.valor, 2) : row.valor,
            },
            {
              key: 'fonte',
              header: 'Origem',
              render: (row) => (
                <span className="inline-flex items-center gap-2">
                  <StatusSeal status="manual" compact />
                  {sourceLabel(row.fonte)}
                </span>
              ),
            },
            { key: 'motivo', header: 'Motivo', render: (row) => row.motivo },
            ...(canManage
              ? [
                  {
                    key: 'acao',
                    header: 'Ação',
                    render: (row: (typeof detail.correcoes)[number]) => (
                      <ReleaseButton
                        creditId={detail.lastro.id}
                        field={row.campo}
                        onChanged={onChanged}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
        <p className="text-caption text-ink-mute">
          A correção vale sobre a servicer até ser solta; se a servicer discordar, abre-se uma
          pendência.
        </p>
      </PanelSection>
      <PanelSection title="Marcos da execução">
        <DataTable
          caption="Marcos da execução da garantia"
          rows={detail.lastro.marcos_execucao}
          getRowKey={(row) => row.id}
          emptyMessage="Nenhum marco registrado."
          columns={[
            { key: 'etapa', header: 'Etapa', render: (row) => row.etapa_rotulo },
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            { key: 'nota', header: 'Nota', render: (row) => row.nota },
            ...(canManage
              ? [
                  {
                    key: 'acao',
                    header: 'Ação',
                    render: (row: (typeof detail.lastro.marcos_execucao)[number]) => (
                      <ReverseStageButton
                        creditId={detail.lastro.id}
                        eventId={row.id}
                        label={row.etapa_rotulo}
                        onChanged={onChanged}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </PanelSection>
    </div>
  );
}

function Registry({ detail }: { detail: CreditDetail }) {
  const credit = detail.lastro;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-end">
        <Link
          href={`/cadastro/instrumentos?instrumento=${credit.id}`}
          className="inline-flex min-h-9 items-center rounded-full border border-hairline-input px-4 text-body-md text-ink hover:bg-canvas-soft"
        >
          Editar no Cadastro
        </Link>
      </div>
      <PanelSection title="Identificadores">
        <DataTable
          caption="Como cada fonte chama esta CCI"
          rows={detail.identificadores}
          getRowKey={(row) => `${row.tipo}-${row.valor}-${row.fonte}`}
          emptyMessage="Nenhum identificador."
          density="dense"
          columns={[
            {
              key: 'tipo',
              header: 'Tipo',
              render: (row) => vocabularyLabel(IDENTIFIER_KIND_LABELS, row.tipo),
            },
            { key: 'valor', header: 'Valor', render: (row) => row.valor },
            { key: 'fonte', header: 'Fonte', render: (row) => sourceLabel(row.fonte) },
          ]}
        />
      </PanelSection>
      <PanelSection title="Dados da servicer">
        <FactList
          items={[
            ['Data-base', formatDate(credit.data_base)],
            ['Fonte', sourceLabel(credit.fonte)],
            ['Saldo devedor', formatCurrency(credit.saldo_devedor)],
            [
              'Valor da garantia',
              credit.valor_garantia !== null ? formatCurrency(credit.valor_garantia) : null,
            ],
            [
              'Valor vencido',
              credit.valor_inadimplente !== null ? formatCurrency(credit.valor_inadimplente) : null,
            ],
            [
              'Dias de atraso',
              credit.dias_atraso !== null ? formatNumber(credit.dias_atraso) : null,
            ],
            [
              'Campos corrigidos pelo analista',
              credit.campos_corrigidos.length > 0
                ? credit.campos_corrigidos.map(fieldLabel).join(', ')
                : null,
            ],
          ]}
        />
      </PanelSection>
      <PanelSection title="Histórico dos fatos">
        <DataTable
          caption="Fatos da servicer por data-base e por conhecimento"
          rows={detail.historico}
          getRowKey={(row) => row.id}
          density="dense"
          columns={[
            {
              key: 'base',
              header: 'Data-base',
              numeric: true,
              render: (row) => formatDate(row.data_base),
            },
            { key: 'fonte', header: 'Fonte', render: (row) => sourceLabel(row.fonte) },
            {
              key: 'saldo',
              header: 'Saldo',
              numeric: true,
              render: (row) => formatCurrency(row.saldo_devedor),
            },
            {
              key: 'atraso',
              header: 'Atraso',
              numeric: true,
              render: (row) =>
                row.dias_atraso === null ? null : `${formatNumber(row.dias_atraso)} d`,
            },
            {
              key: 'sabido',
              header: 'Conhecido',
              numeric: true,
              render: (row) =>
                `${formatDate(row.conhecido_desde)}${row.conhecido_ate ? ` a ${formatDate(row.conhecido_ate)}` : ''}`,
            },
          ]}
        />
        <p className="text-caption text-ink-mute">
          Cada linha é o que o sistema soube em um momento. Corrigir um fato fecha o conhecimento da
          linha antiga e abre outra: nada se apaga.
        </p>
      </PanelSection>
    </div>
  );
}

/**
 * A página do lastro de crédito (CCI): caminho, números-chave e as abas com conteúdo (Panorama,
 * Carteira › Quem carrega, Análise, Risco, Governança e Cadastro). A aba sem conteúdo não aparece.
 */
export function CreditPage({
  id,
  tab,
  subTab,
  canManage = false,
}: {
  id: string;
  tab: string;
  subTab?: string;
  /** `gerir_credito`: decidir, registrar etapa, corrigir campo e mexer no colateral. */
  canManage?: boolean;
}) {
  const { state: remote, reload } = useCreditDetail(id);
  if (remote.status === 'loading') return <LoadingSkeleton variant="page" rows={6} />;
  if (remote.status === 'error') {
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  }
  if (!isCreditTab(tab)) return null;

  const detail = remote.data;
  const credit = detail.lastro;
  const assessment = detail.avaliacao;
  const activeTab: CreditTab = tab;
  const subTabs = creditSubTabs(activeTab);
  const activeSub =
    subTab && isCreditSubTab(activeTab, subTab) ? subTab : defaultCreditSubTab(activeTab);

  const definition = findEntity('lastro');
  const tabs = (definition ? tabsForEntity(definition) : [])
    .filter((item) => isCreditTab(item.id))
    .map((item) => ({
      id: item.id,
      label: item.label,
      href: entityHref({ entityType: 'lastro', id: credit.id, tab: item.id }),
    }));
  const active = definition ? tabsForEntity(definition).find((item) => item.id === tab) : null;
  const code = credit.codigos.servicer ?? credit.codigos.cetip ?? credit.nome;

  const figures: Figure[] = [
    {
      label: 'Saldo devedor',
      value: formatMillions(credit.saldo_devedor),
      context: `${formatCurrency(credit.saldo_devedor)} · data-base ${formatDate(credit.data_base)}`,
    },
    {
      label: 'Atraso',
      value: credit.dias_atraso !== null ? `${formatNumber(credit.dias_atraso)} d` : '—',
      context:
        credit.valor_inadimplente !== null
          ? `Vencido: ${formatCurrency(credit.valor_inadimplente)}`
          : undefined,
    },
    {
      label: 'LTV',
      value: formatPoints(assessment?.ltv),
      context:
        credit.valor_garantia !== null
          ? `Garantia ${formatCurrency(credit.valor_garantia)}`
          : 'Sem valor de garantia',
    },
    {
      label: 'Rating',
      value: ratingLabel(detail),
      context: assessment
        ? assessment.rating.preliminar
          ? 'Preliminar'
          : (assessment.rating.grau ?? undefined)
        : 'Sem execução do motor',
      status: assessment?.rating.preliminar ? 'estimated' : undefined,
    },
    {
      label: 'Execução 9.514',
      value: credit.execucao.etapa ? credit.execucao.etapa_rotulo : 'Fora',
      context:
        credit.execucao.dias_na_etapa !== null
          ? `${formatNumber(credit.execucao.dias_na_etapa)} dias na etapa`
          : credit.execucao.etapa
            ? 'Dias na etapa desconhecidos'
            : undefined,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <EntityHeader
        path={[
          { label: 'Operação', href: '/operacao' },
          { label: 'CCIs', href: '/operacao/ccis' },
          { label: code },
        ]}
        name={code}
        seals={
          <>
            <Pill>CCI</Pill>
            {credit.veiculo ? <Pill>{credit.veiculo.nome}</Pill> : null}
            {!credit.confirmada_no_arquivo_mais_recente ? <StatusSeal status="break" /> : null}
          </>
        }
      />
      <FiguresBand figures={figures} />
      <Tabs items={tabs} activeId={tab} label={`Abas de ${code}`} />
      {subTabs.length > 0 ? (
        <SubTabs
          label={`Sub-abas de ${active?.label ?? ''}`}
          activeId={activeSub ?? ''}
          items={subTabs.map((subId) => ({
            id: subId,
            label: CREDIT_SUB_TAB_LABELS[subId] ?? subId,
            href: `${entityHref({ entityType: 'lastro', id: credit.id, tab })}/${subId}`,
          }))}
        />
      ) : null}
      <div className="flex flex-col gap-2">
        <h2 className="text-heading-lg text-ink-heading">
          {active?.label}
          {activeSub ? ` › ${CREDIT_SUB_TAB_LABELS[activeSub] ?? activeSub}` : ''}
        </h2>
        {active?.question ? <p className="text-body-lg text-ink-mute">{active.question}</p> : null}
      </div>
      {tab === 'panorama' ? <Panorama detail={detail} /> : null}
      {tab === 'carteira' && activeSub ? (
        <Portfolio detail={detail} sub={activeSub} canManage={canManage} onChanged={reload} />
      ) : null}
      {tab === 'analise' ? (
        <Analysis detail={detail} canManage={canManage} onChanged={reload} />
      ) : null}
      {tab === 'risco' && activeSub === 'inadimplencia-e-pdd' ? <PddPanel detail={detail} /> : null}
      {tab === 'risco' && activeSub === 'simulador-de-pdd' ? (
        <ProvisionSimulator detail={detail} />
      ) : null}
      {tab === 'risco' && activeSub === 'execucao-9514' ? (
        <ExecutionPanel detail={detail} canManage={canManage} onChanged={reload} />
      ) : null}
      {tab === 'governanca' ? (
        <Governance detail={detail} canManage={canManage} onChanged={reload} />
      ) : null}
      {tab === 'cadastro' ? <Registry detail={detail} /> : null}
    </div>
  );
}
