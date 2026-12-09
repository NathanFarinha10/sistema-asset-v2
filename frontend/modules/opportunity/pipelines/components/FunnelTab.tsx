'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DeleteRecord } from '@/shared/components/ui/DeleteRecord';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { FilterChips } from '@/shared/components/ui/FilterChips';
import { Modal } from '@/shared/components/ui/Modal';
import { SearchPicker, type PickerOption } from '@/shared/components/ui/SearchPicker';
import { SidePanel } from '@/shared/components/ui/SidePanel';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate, formatMillions } from '@/shared/utils/format';

import type { Area, OpportunityItem, PipelineOptions } from '../schemas/pipeline.schemas';
import {
  assignOpportunity,
  createOpportunity,
  deleteOpportunity,
  getOpportunity,
  listOpportunities,
  moveOpportunity,
  searchParties,
} from '../services/pipeline.service';
import {
  FUNNEL_COPY,
  funnelKind,
  hasStageRequirements,
  OWNER_SELF,
  ownerText,
  parseAmount,
  pendingCriteria,
  queueOfOwner,
} from '../utils/pipelineView';

import { AssignModal } from './AssignModal';
import { FunnelReadingSection } from './FunnelReadingSection';
import { DocumentsSection, ParticipantsSection, ViabilitySection } from './PipelineRecords';
import { StageRequirements } from './StageRequirements';

const loadFunnel = (key: string) => listOpportunities(key.split('#')[0] as Area);
const loadDetail = (key: string) => getOpportunity(key.split('#')[0]);

const errorText = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const FUND_TYPES = ['FIDC', 'FII', 'FIAGRO', 'FIM', 'FIRF', 'FIA', 'FIP', 'Outro'];

type Funnel = PipelineOptions['funis'][number];

function OpportunityCard({
  item,
  isFund,
  onOpen,
}: {
  item: OpportunityItem;
  /** O funil de fundos não mostra probabilidade (7/12/2026). */
  isFund: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full flex-col gap-1 rounded-md border border-hairline bg-canvas p-3 text-left transition-colors hover:bg-canvas-soft"
    >
      <span className="text-body-md text-ink">{item.titulo}</span>
      <span className="text-caption text-ink-mute">
        {[item.produto, item.cliente ?? item.parte?.nome ?? item.pessoa?.nome, item.fundo?.nome]
          .filter(Boolean)
          .join(' · ') || 'Sem cliente'}
      </span>
      <span className="tnum flex flex-wrap gap-x-3 text-caption">
        <span className="text-ink-secondary">
          {item.valor_esperado === null ? 'Sem valor' : formatMillions(item.valor_esperado)}
        </span>
        {!isFund && item.probabilidade_pct !== null ? (
          <span className="text-ink-mute">{item.probabilidade_pct}%</span>
        ) : null}
        {item.previsao_fechamento ? (
          <span className="text-ink-mute">{formatDate(item.previsao_fechamento)}</span>
        ) : null}
      </span>
      {item.motivo_perda ? (
        <span className="text-caption text-ink-mute">Motivo: {item.motivo_perda}</span>
      ) : null}
    </button>
  );
}

function NewOpportunityModal({
  area,
  options,
  onClose,
  onCreated,
}: {
  area: Area;
  options: PipelineOptions;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const kind = funnelKind(area);
  const copy = FUNNEL_COPY[kind];
  const [title, setTitle] = useState('');
  const isFund = kind === 'fundos';
  const [party, setParty] = useState<PickerOption | null>(null);
  const [client, setClient] = useState('');
  const [fundId, setFundId] = useState('');
  const [product, setProduct] = useState(isFund ? 'FIDC' : '');
  const [amount, setAmount] = useState('');
  const [probability, setProbability] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [ownerId, setOwnerId] = useState('');
  /** Funil de fundos: "Eu" ou a fila que responde pela oportunidade. */
  const [owner, setOwner] = useState(OWNER_SELF);
  const [notes, setNotes] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const submit = async () => {
    const value = parseAmount(amount);
    const prob = !isFund && probability.trim() ? Number(probability) : null;
    if (title.trim().length < 2) {
      setState({ busy: false, error: `${copy.title}: dê um nome.` });
      return;
    }
    if (isFund && client.trim().length < 2) {
      setState({ busy: false, error: `${copy.person}: informe o nome.` });
      return;
    }
    if (!isFund && !party) {
      setState({ busy: false, error: `${copy.person}: escolha uma relação do cadastro.` });
      return;
    }
    if (amount.trim() && value === null) {
      setState({ busy: false, error: `${copy.amount}: digite um número.` });
      return;
    }
    if (prob !== null && (!Number.isInteger(prob) || prob < 0 || prob > 100)) {
      setState({ busy: false, error: 'Probabilidade: um inteiro de 0 a 100.' });
      return;
    }
    setState({ busy: true, error: null });
    try {
      const id = await createOpportunity(area, {
        titulo: title.trim(),
        pessoa_id: null,
        parte_id: isFund ? null : (party?.id ?? null),
        cliente: isFund ? client.trim() : null,
        fundo_id: fundId || null,
        produto: product.trim() || null,
        valor_esperado: value,
        probabilidade_pct: prob,
        previsao_fechamento: closeDate || null,
        responsavel_id: isFund ? null : ownerId || null,
        responsavel_fila: isFund ? queueOfOwner(owner) : null,
        observacoes: notes.trim() || null,
      });
      onCreated(id);
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A oportunidade não foi criada.') });
    }
  };
  return (
    <Modal
      title={copy.newItem}
      subtitle={
        isFund ? undefined : 'Uma proposta ou mandato com um investidor ou parceiro já cadastrado.'
      }
      open
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={state.busy}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={state.busy}>
            {state.busy ? 'Criando…' : 'Criar'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={copy.title}>
          <TextInput value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        {isFund ? (
          <Field label={copy.person}>
            <TextInput
              required
              value={client}
              onChange={(event) => setClient(event.target.value)}
            />
          </Field>
        ) : (
          <Field label={copy.person} hint="Vem do cadastro da aba Cadastro, nesta página.">
            <SearchPicker
              label="Buscar investidor ou parceiro"
              value={party}
              onChange={setParty}
              search={searchParties}
              placeholder="Nome da relação"
            />
          </Field>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isFund ? (
            <Field label={copy.product}>
              <Select value={product} onChange={(event) => setProduct(event.target.value)}>
                {FUND_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <>
              <Field label="Fundo oferecido (se houver)">
                <Select value={fundId} onChange={(event) => setFundId(event.target.value)}>
                  <option value="">Nenhum</option>
                  {options.fundos.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={copy.product}>
                <TextInput value={product} onChange={(event) => setProduct(event.target.value)} />
              </Field>
            </>
          )}
          <Field label={copy.amount}>
            <TextInput
              className="tnum"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
          {isFund ? null : (
            <Field label="Probabilidade (%)">
              <TextInput
                className="tnum"
                inputMode="numeric"
                value={probability}
                onChange={(event) => setProbability(event.target.value)}
              />
            </Field>
          )}
          <Field label={copy.closeDate}>
            <DateInput value={closeDate} onChange={(event) => setCloseDate(event.target.value)} />
          </Field>
          {isFund ? (
            <Field label="Responsável">
              <Select value={owner} onChange={(event) => setOwner(event.target.value)}>
                <option value={OWNER_SELF}>Eu</option>
                {options.filas.map((queue) => (
                  <option key={queue.id} value={queue.id}>
                    Fila {queue.nome}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Responsável" hint="Em branco, você.">
              <Select value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
                <option value="">Eu</option>
                {options.usuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
        <Field label={copy.notes}>
          <TextArea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </Field>
        {state.error ? (
          <p role="alert" className="text-body-md text-destructive">
            {state.error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function OpportunityPanel({
  id,
  area,
  funnel,
  options,
  canEdit,
  onClose,
  onChanged,
  onOpenStructuring,
}: {
  id: string;
  area: Area;
  funnel: Funnel;
  options: PipelineOptions;
  canEdit: boolean;
  onClose: () => void;
  onChanged: () => void;
  onOpenStructuring?: (structuringId: string) => void;
}) {
  const [version, setVersion] = useState(0);
  const remote = useRemote(`${id}#${version}`, loadDetail);
  const [stage, setStage] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const o = remote?.status === 'ready' ? remote.data : null;
  const changed = () => {
    setVersion((v) => v + 1);
    onChanged();
  };
  const criteria = o ? pendingCriteria(o.criterios, stage) : [];
  const blocked = criteria.some((c) => !c.cumprido);
  const move = async () => {
    if (!stage) return;
    setState({ busy: true, error: null });
    try {
      await moveOpportunity(id, {
        etapa: stage,
        motivo: reason,
        nota: note,
      });
      setStage('');
      setReason('');
      setNote('');
      setState({ busy: false, error: null });
      changed();
    } catch (error) {
      setState({ busy: false, error: errorText(error, 'A etapa não mudou.') });
    }
  };
  const isFund = funnelKind(area) === 'fundos';
  const copy = FUNNEL_COPY[funnelKind(area)];
  return (
    <SidePanel title={o?.titulo ?? 'Oportunidade'} open onClose={onClose}>
      {remote?.status === 'loading' ? <LoadingSkeleton variant="page" rows={4} /> : null}
      {remote?.status === 'error' ? (
        <ErrorState code={remote.code}>{remote.message}</ErrorState>
      ) : null}
      {o ? (
        <div className="flex flex-col gap-8">
          <PanelSection title={isFund ? 'Oportunidade de fundo' : 'Negócio'}>
            <FactList
              items={[
                ['Etapa', o.etapa_nome],
                [isFund ? 'Tipo de fundo' : 'Produto ou mandato', o.produto],
                [
                  isFund ? 'Cliente ou parceiro' : 'Investidor',
                  isFund
                    ? (o.cliente ?? o.pessoa?.nome ?? null)
                    : (o.parte?.nome ?? o.pessoa?.nome ?? null),
                ],
                ...(isFund
                  ? []
                  : ([['Fundo', o.fundo?.nome ?? null]] as [string, string | null][])),
                [
                  isFund ? 'PL-alvo' : 'Valor esperado',
                  o.valor_esperado === null ? null : (
                    <span key="v" className="tnum">
                      {formatCurrency(o.valor_esperado)}
                    </span>
                  ),
                ],
                ...(isFund
                  ? []
                  : ([
                      [
                        'Probabilidade',
                        o.probabilidade_pct === null ? null : `${o.probabilidade_pct}%`,
                      ],
                    ] as [string, string | null][])),
                [copy.closeDate, o.previsao_fechamento ? formatDate(o.previsao_fechamento) : null],
                [
                  'Responsável',
                  <span key="owner" className="flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      {ownerText(o.responsavel?.nome ?? null, o.fila?.nome ?? null) ?? '—'}
                    </span>
                    {isFund && canEdit && !o.fechada_em ? (
                      <Button size="sm" variant="ghost" onClick={() => setAssigning(true)}>
                        Atribuir
                      </Button>
                    ) : null}
                  </span>,
                ],
                ['Motivo', o.motivo_perda],
                [
                  'Aprovação',
                  o.aprovacao
                    ? [
                        o.aprovacao.aprovado_por,
                        o.aprovacao.data_comite
                          ? `comitê de ${formatDate(o.aprovacao.data_comite)}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(', ')
                    : null,
                ],
                [copy.notes, o.observacoes],
              ]}
            />
          </PanelSection>

          {assigning ? (
            <AssignModal
              stageName={o.etapa_nome}
              users={options.usuarios}
              queues={options.filas_atribuicao}
              assign={(destination) => assignOpportunity(o.id, destination)}
              onClose={() => setAssigning(false)}
              onSaved={() => {
                setAssigning(false);
                changed();
              }}
            />
          ) : null}

          {isFund ? (
            <PanelSection title="Viabilidade">
              <ViabilitySection
                opportunityId={o.id}
                viabilities={o.viabilidades}
                documents={o.documentos}
                verdicts={options.pareceres}
                classTypes={options.tipos_classe}
                canEdit={canEdit}
                onChanged={changed}
              />
            </PanelSection>
          ) : null}

          <PanelSection title="Documentos">
            <DocumentsSection
              owner={{ kind: 'oportunidade', id: o.id }}
              documents={o.documentos}
              types={options.tipos_documento}
              canEdit={canEdit}
              onChanged={changed}
              defaultType={isFund ? 'estudo_viabilidade' : 'proposta'}
            />
          </PanelSection>

          {isFund ? (
            <PanelSection title="Participantes">
              <ParticipantsSection
                owner={{ kind: 'oportunidade', id: o.id }}
                participants={o.participantes}
                roles={options.papeis}
                canEdit={canEdit}
                onChanged={changed}
              />
            </PanelSection>
          ) : null}

          {isFund && hasStageRequirements(o.requisitos, o.etapa) ? (
            <PanelSection title="Requisitos da etapa">
              <StageRequirements
                opportunityId={o.id}
                requirements={o.requisitos}
                currentStage={o.etapa}
                stageNames={funnel.etapas}
                users={options.usuarios}
                canEdit={canEdit}
                onChanged={changed}
              />
            </PanelSection>
          ) : null}
          {isFund && funnel.aprovacao && o.etapa === funnel.aprovacao ? (
            <PanelSection title="Estruturação">
              {o.estruturacoes.length > 0 ? (
                <ul className="flex flex-col gap-1 text-body-md">
                  {o.estruturacoes.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        className="text-primary underline-offset-2 hover:underline"
                        onClick={() => onOpenStructuring?.(s.id)}
                      >
                        {s.nome}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-body-md text-ink-mute">
                  O fundo aparece na aba Estruturação assim que a etapa é gravada.
                </p>
              )}
            </PanelSection>
          ) : null}

          {canEdit ? (
            <PanelSection title="Mudar de etapa">
              <div className="flex flex-col gap-3">
                <Field label="Nova etapa">
                  <Select value={stage} onChange={(event) => setStage(event.target.value)}>
                    <option value="">Escolha</option>
                    {funnel.etapas
                      .filter((e) => e.id !== o.etapa)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.nome}
                        </option>
                      ))}
                  </Select>
                </Field>
                {stage === funnel.perda ? (
                  <Field label="Motivo">
                    <TextInput value={reason} onChange={(event) => setReason(event.target.value)} />
                  </Field>
                ) : null}
                {criteria.length > 0 ? (
                  <ul className="flex flex-col gap-1" aria-label="Critérios da etapa">
                    {criteria.map((c) => (
                      <li
                        key={c.id}
                        className={`text-body-md ${c.cumprido ? 'text-ink' : 'text-overdue'}`}
                      >
                        <span aria-hidden="true">{c.cumprido ? '✓' : '○'}</span> {c.nome}
                        <span className="sr-only">{c.cumprido ? ' (cumprido)' : ' (falta)'}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <Field label="Nota">
                  <TextInput value={note} onChange={(event) => setNote(event.target.value)} />
                </Field>
                <div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!stage || blocked || state.busy}
                    onClick={() => void move()}
                  >
                    Mover
                  </Button>
                </div>
              </div>
            </PanelSection>
          ) : null}
          {state.error ? (
            <p role="alert" className="text-body-md text-destructive">
              {state.error}
            </p>
          ) : null}

          {canEdit ? (
            <PanelSection title="Excluir cadastro">
              <DeleteRecord
                noun="a oportunidade"
                name={o.titulo}
                consequence={
                  isFund
                    ? 'A atividade da fila, o fundo em estruturação em andamento e os pedidos de aprovação abertos são cancelados. Um fundo já criado no Cadastro não é tocado.'
                    : undefined
                }
                onDelete={(motivo) => deleteOpportunity(o.id, motivo)}
                onDeleted={() => {
                  onChanged();
                  onClose();
                }}
              />
            </PanelSection>
          ) : null}

          <PanelSection title="Histórico">
            <ol className="flex flex-col gap-3">
              {o.historico.map((e, index) => (
                <li
                  key={`${e.em}|${index}`}
                  className="flex flex-col gap-0.5 border-l-2 border-hairline pl-3"
                >
                  <span className="text-body-md text-ink">
                    {e.de_nome ? `${e.de_nome} → ${e.para_nome}` : `Criada em ${e.para_nome}`}
                  </span>
                  <span className="text-caption text-ink-mute">
                    {e.por ?? 'sistema'} ·{' '}
                    <span className="tnum">{new Date(e.em).toLocaleString('pt-BR')}</span>
                    {e.nota ? ` · ${e.nota}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </PanelSection>
        </div>
      ) : null}
    </SidePanel>
  );
}

type View = 'andamento' | 'sucesso' | 'perda';

/**
 * O funil da área: números-chave e uma coluna por etapa em andamento. As encerradas (sucesso e
 * perda) aparecem por filtro, em vez de ficar recolhidas embaixo (pedido do usuário de
 * 17/11/2026). A oportunidade abre num painel com os dados, a mudança de etapa e o histórico.
 */
export function FunnelTab({
  area,
  options,
  canEdit,
  openId,
  onOpen,
  onOpenStructuring,
}: {
  area: Area;
  options: PipelineOptions;
  canEdit: boolean;
  openId: string | null;
  onOpen: (id: string | null) => void;
  onOpenStructuring?: (structuringId: string) => void;
}) {
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<View>('andamento');
  const remote = useRemote(`${area}#${version}`, loadFunnel);
  const funnel = options.funis.find((f) => f.area === area);
  if (!funnel) return null;
  if (!remote || remote.status === 'loading') return <LoadingSkeleton variant="page" rows={4} />;
  if (remote.status === 'error')
    return <ErrorState code={remote.code}>{remote.message}</ErrorState>;
  const { funil, oportunidades } = remote.data;
  const isFund = funnelKind(area) === 'fundos';
  const copy = FUNNEL_COPY[funnelKind(area)];
  const final = new Set([funnel.sucesso, funnel.perda]);
  const open = funil.etapas.filter((e) => !final.has(e.id));
  const won = funil.etapas.find((e) => e.id === funnel.sucesso);
  const lost = funil.etapas.find((e) => e.id === funnel.perda);
  const structuring = funil.etapas.find((e) => e.id === funnel.aprovacao);
  const column = (stage: string) => oportunidades.filter((o) => o.etapa === stage);
  const closedList = view === 'sucesso' ? column(funnel.sucesso) : column(funnel.perda);
  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        compact
        figures={[
          { label: 'Em andamento', value: String(funil.abertas) },
          {
            label: isFund ? 'PL-alvo em aberto' : 'Valor em aberto',
            value: formatMillions(funil.valor_aberto),
            // O funil de fundos não mostra a nota de quantas estão sem valor.
            context:
              !isFund && funil.abertas_sem_valor > 0
                ? `${funil.abertas_sem_valor} sem valor informado`
                : undefined,
          },
          ...(isFund
            ? []
            : [
                {
                  label: 'Ponderado',
                  value: formatMillions(funil.valor_ponderado),
                  context: 'valor × probabilidade',
                },
              ]),
          {
            label: isFund ? 'Concluídas' : (won?.nome ?? 'Sucesso'),
            value: String(won?.quantidade ?? 0),
            context: formatMillions(won?.valor ?? 0),
          },
          // O funil de investidores já fecha em quatro com o "Ponderado"; o de fundos ganha as
          // que estão na etapa de estruturação.
          ...(isFund
            ? [
                {
                  label: 'Em Estruturação',
                  value: String(structuring?.quantidade ?? 0),
                  context: formatMillions(structuring?.valor ?? 0),
                },
              ]
            : []),
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<View>
          label="Mostrar"
          value={view}
          onChange={setView}
          options={[
            { id: 'andamento', label: 'Em andamento', count: funil.abertas },
            {
              id: 'sucesso',
              label: isFund ? 'Concluídas' : (won?.nome ?? 'Sucesso'),
              count: won?.quantidade ?? 0,
            },
            {
              id: 'perda',
              label: isFund ? 'Reprovadas' : (lost?.nome ?? 'Perda'),
              count: lost?.quantidade ?? 0,
            },
          ]}
        />
        {canEdit ? (
          <Button variant="primary" onClick={() => setCreating(true)}>
            {copy.newItem}
          </Button>
        ) : null}
      </div>
      {view === 'andamento' ? (
        <div
          className={`grid grid-cols-1 gap-3 md:grid-cols-2 ${open.length >= 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}
        >
          {open.map((stage) => (
            <section
              key={stage.id}
              aria-label={stage.nome}
              className="flex min-w-0 flex-col gap-2 rounded-lg bg-canvas-soft p-3"
            >
              <h3 className="flex items-baseline justify-between gap-2 text-heading-sm text-ink-heading">
                {stage.nome}
                <span className="tnum text-caption text-ink-mute">
                  {stage.quantidade} · {formatMillions(stage.valor)}
                </span>
              </h3>
              {column(stage.id).map((item) => (
                <OpportunityCard
                  key={item.id}
                  item={item}
                  isFund={isFund}
                  onOpen={() => onOpen(item.id)}
                />
              ))}
            </section>
          ))}
        </div>
      ) : closedList.length === 0 ? (
        <EmptyState title="Nada nesta etapa">Nenhuma {copy.item} encerrada assim.</EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {closedList.map((item) => (
            <li key={item.id}>
              <OpportunityCard item={item} isFund={isFund} onOpen={() => onOpen(item.id)} />
            </li>
          ))}
        </ul>
      )}

      {isFund ? null : <FunnelReadingSection area={area} version={version} />}

      {openId ? (
        <OpportunityPanel
          key={openId}
          id={openId}
          area={area}
          funnel={funnel}
          options={options}
          canEdit={canEdit}
          onClose={() => onOpen(null)}
          onChanged={() => setVersion((v) => v + 1)}
          onOpenStructuring={onOpenStructuring}
        />
      ) : null}
      {creating ? (
        <NewOpportunityModal
          area={area}
          options={options}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            setVersion((v) => v + 1);
            onOpen(id);
          }}
        />
      ) : null}
    </div>
  );
}
