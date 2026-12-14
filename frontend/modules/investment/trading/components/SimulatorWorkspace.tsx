'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { FactList } from '@/shared/components/ui/FactList';
import { Field, Select } from '@/shared/components/ui/Field';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PartialDataBanner,
} from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatCurrency, formatDate } from '@/shared/utils/format';

import type { Scenario, Simulation, SimulatorContext } from '../schemas/simulator.schemas';
import {
  archiveScenario,
  createScenario,
  getSimulatorContext,
  listScenarios,
  runSimulation,
  updateScenario,
} from '../services/simulator.service';
import { listClasses } from '../services/trading.service';
import {
  buildScenarioBody,
  buildSimulationBody,
  draftsFromScenario,
  emptyOperation,
  type FlowDraft,
  type OperationDraft,
} from '../utils/simulatorForm';

import { SimulationResult } from './SimulationResult';
import { ArchiveScenarioModal, SaveScenarioModal, type SaveScenarioForm } from './SimulatorDialogs';
import { SimulatorEditor } from './SimulatorEditor';
import { SimulatorScenarios } from './SimulatorScenarios';

const loadClasses = () => listClasses();
const loadContext = (key: string) => {
  const [classId, asOf = ''] = key.split('|');
  return getSimulatorContext(classId, asOf || null);
};
const loadScenarios = (key: string) => listScenarios(key.split('#')[0]);

const messageOf = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const RULE_BASE_LABELS: Record<string, string> = {
  classe: 'Regras da classe',
  fundo: 'Regras do fundo',
};

const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML ANBIMA',
  memoria_de_calculo: 'Memória de cálculo',
};

const PROFILE_LABELS: Record<string, string> = {
  FII: 'FII',
  FIDC: 'FIDC',
  FIM: 'FIM',
  FIP: 'FIP',
  FIAGRO: 'FIAGRO',
  outro: 'Outro',
};

interface RunState {
  busy: boolean;
  error: string | null;
  result: Simulation | null;
}
const IDLE: RunState = { busy: false, error: null, result: null };

interface DialogState {
  kind: 'save' | 'archive' | null;
  busy: boolean;
  error: string | null;
}
const CLOSED: DialogState = { kind: null, busy: false, error: null };

export interface SimulatorWorkspaceProps {
  title: string;
  question: string;
  /** Salvar e arquivar cenários (`simular_operacao`). Simular é livre. */
  canSave: boolean;
  /** A data-base da faixa (`?data=`); nulo é hoje. */
  asOf: string | null;
}

/**
 * Operação › Trading › Simulador: operações hipotéticas sobre a carteira de uma classe, com o
 * antes e o depois. É o mesmo motor da etapa de pré-trade; nada vai para a carteira.
 */
export function SimulatorWorkspace({ title, question, canSave, asOf }: SimulatorWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const classId = params.get('classe') ?? '';
  const scenarioParam = params.get('cenario');

  const [operations, setOperations] = useState<OperationDraft[]>(() => [emptyOperation()]);
  const [flows, setFlows] = useState<FlowDraft[]>([]);
  const [run, setRun] = useState<RunState>(IDLE);
  const [dialog, setDialog] = useState<DialogState>(CLOSED);
  const [notice, setNotice] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  /** O cenário cujas linhas já foram para o editor (para não sobrescrever a edição). */
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const classes = useRemote('classes', loadClasses);
  const context = useRemote(classId ? `${classId}|${asOf ?? ''}` : null, loadContext);
  const scenarios = useRemote(classId ? `${classId}#${version}` : null, loadScenarios);
  const scenarioList = scenarios?.status === 'ready' ? scenarios.data : null;

  const applyScenario = (scenario: Scenario) => {
    const drafts = draftsFromScenario(scenario);
    setOperations(drafts.operations);
    setFlows(drafts.flows);
    setAppliedId(scenario.id);
    setRun(IDLE);
  };

  // Chegou com `?cenario=` na URL: leva as linhas ao editor assim que a lista carrega.
  if (scenarioParam && scenarioList && scenarioParam !== appliedId) {
    const found = scenarioList.find((item) => item.id === scenarioParam);
    if (found) applyScenario(found);
  }
  const opened = scenarioList?.find((item) => item.id === scenarioParam) ?? null;

  const go = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const text = next.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  };

  const selectClass = (next: string) => {
    setOperations([emptyOperation()]);
    setFlows([]);
    setRun(IDLE);
    setAppliedId(null);
    setNotice(null);
    go({ classe: next || null, cenario: null });
  };

  const openScenario = (scenario: Scenario) => {
    setNotice(null);
    applyScenario(scenario);
    go({ cenario: scenario.id });
  };

  const readyContext: SimulatorContext | null = context?.status === 'ready' ? context.data : null;
  const hasBase = readyContext !== null && readyContext.base !== null;
  const canRun = Boolean(classId) && hasBase && !run.busy;

  const simulate = async () => {
    const built = buildSimulationBody({ classId, asOf, operations, flows });
    if (!built.ok) {
      setRun({ busy: false, error: built.error, result: null });
      return;
    }
    setRun({ busy: true, error: null, result: null });
    try {
      const result = await runSimulation(built.data);
      setRun({ busy: false, error: null, result });
    } catch (error) {
      setRun({
        busy: false,
        error: messageOf(error, 'Não foi possível simular as operações.'),
        result: null,
      });
    }
  };

  const save = async (form: SaveScenarioForm) => {
    const built = buildScenarioBody({
      classId,
      name: form.name,
      note: form.note,
      operations,
      flows,
    });
    if (!built.ok) {
      setDialog({ kind: 'save', busy: false, error: built.error });
      return;
    }
    setDialog({ kind: 'save', busy: true, error: null });
    try {
      const { nome, nota, operacoes, fluxos } = built.data;
      const id =
        opened && !form.asNew
          ? await updateScenario(opened.id, { nome, nota, operacoes, fluxos })
          : await createScenario(built.data);
      setAppliedId(id);
      setVersion((current) => current + 1);
      setDialog(CLOSED);
      setNotice(`Cenário “${built.data.nome}” salvo.`);
      go({ cenario: id });
    } catch (error) {
      setDialog({
        kind: 'save',
        busy: false,
        error: messageOf(error, 'Não foi possível salvar o cenário.'),
      });
    }
  };

  const archive = async () => {
    if (!opened) return;
    setDialog({ kind: 'archive', busy: true, error: null });
    try {
      await archiveScenario(opened.id);
      setAppliedId(null);
      setVersion((current) => current + 1);
      setDialog(CLOSED);
      setNotice(`Cenário “${opened.nome}” arquivado.`);
      go({ cenario: null });
    } catch (error) {
      setDialog({
        kind: 'archive',
        busy: false,
        error: messageOf(error, 'Não foi possível arquivar o cenário.'),
      });
    }
  };

  return (
    <section className="flex flex-col gap-6" aria-label="Simulador">
      <PageHeader
        title={title}
        question={question}
        actions={
          <Button variant="primary" disabled={!canRun} onClick={() => void simulate()}>
            {run.busy ? 'Simulando…' : 'Simular'}
          </Button>
        }
      />

      <Card>
        {classes?.status === 'error' ? (
          <p role="alert" className="mb-3 text-body-md text-destructive">
            {classes.message}
          </p>
        ) : null}
        <Field label="Fundo e classe" className="max-w-xl">
          <Select
            value={classId}
            disabled={classes?.status !== 'ready'}
            onChange={(event) => selectClass(event.target.value)}
          >
            <option value="">
              {classes?.status === 'loading' ? 'Carregando classes…' : 'Escolha a classe…'}
            </option>
            {classes?.status === 'ready'
              ? classes.data.map((item) => (
                  <option key={item.classe_id} value={item.classe_id}>
                    {item.fundo_nome} · {item.classe_nome}
                  </option>
                ))
              : null}
          </Select>
        </Field>
      </Card>

      {!classId ? (
        <EmptyState title="Escolha uma classe para simular">
          O simulador testa compras, vendas, captações e resgates hipotéticos sobre a carteira da
          classe e mostra o antes e o depois do enquadramento, da liquidez e do risco. Nada vai para
          a carteira; você pode salvar o cenário para reabrir depois.
        </EmptyState>
      ) : null}

      {classId && context?.status === 'loading' ? (
        <LoadingSkeleton variant="table" rows={5} />
      ) : null}
      {classId && context?.status === 'error' ? (
        <ErrorState title="Não foi possível carregar a carteira da classe" code={context.code}>
          {context.message}
        </ErrorState>
      ) : null}

      {readyContext ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card title="Base da simulação">
              <FactList
                items={[
                  ['Fundo › classe', `${readyContext.fundo} › ${readyContext.classe}`],
                  [
                    'Data da carteira',
                    readyContext.base ? (
                      <span key="d" className="tnum">
                        {formatDate(readyContext.base.data)}
                      </span>
                    ) : null,
                  ],
                  [
                    'PL',
                    readyContext.base ? (
                      <span key="pl" className="tnum">
                        {formatCurrency(readyContext.base.pl)}
                      </span>
                    ) : null,
                  ],
                  [
                    'Fonte',
                    readyContext.base?.fonte
                      ? (SOURCE_LABELS[readyContext.base.fonte] ?? readyContext.base.fonte)
                      : null,
                  ],
                  [
                    'Base da regra',
                    RULE_BASE_LABELS[readyContext.base_da_regra] ?? readyContext.base_da_regra,
                  ],
                  [
                    'Perfil',
                    readyContext.perfil
                      ? (PROFILE_LABELS[readyContext.perfil] ?? readyContext.perfil)
                      : null,
                  ],
                ]}
              />
            </Card>

            {!readyContext.base ? (
              <PartialDataBanner>
                Esta classe não tem carteira até a data escolhida. Sem carteira-base não há o que
                simular: escolha outra data na faixa da seção ou outra classe.
              </PartialDataBanner>
            ) : null}

            {readyContext.base ? (
              <Card
                title="O que simular"
                actions={
                  canSave ? (
                    <>
                      {opened ? (
                        <Button
                          size="sm"
                          onClick={() => setDialog({ kind: 'archive', busy: false, error: null })}
                        >
                          Arquivar
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        onClick={() => setDialog({ kind: 'save', busy: false, error: null })}
                      >
                        Salvar cenário
                      </Button>
                    </>
                  ) : undefined
                }
              >
                <SimulatorEditor
                  context={readyContext}
                  operations={operations}
                  flows={flows}
                  onOperationsChange={setOperations}
                  onFlowsChange={setFlows}
                />
                {!canSave ? (
                  <p className="mt-4 text-caption text-ink-mute">
                    Seu papel simula, mas não salva nem arquiva cenários.
                  </p>
                ) : null}
              </Card>
            ) : null}

            {notice ? (
              <p role="status" className="text-body-md text-success">
                {notice}
              </p>
            ) : null}
            {run.error ? (
              <p role="alert" className="text-body-md text-destructive">
                {run.error}
              </p>
            ) : null}
            {run.busy ? <LoadingSkeleton variant="table" rows={6} /> : null}
            {run.result ? <SimulationResult simulation={run.result} /> : null}
          </div>

          <aside aria-label="Cenários">
            <SimulatorScenarios
              state={scenarios}
              selectedId={opened?.id ?? null}
              onOpen={openScenario}
            />
          </aside>
        </div>
      ) : null}

      {dialog.kind === 'save' ? (
        <SaveScenarioModal
          opened={opened ? { id: opened.id, nome: opened.nome, nota: opened.nota } : null}
          busy={dialog.busy}
          error={dialog.error}
          onSubmit={(form) => void save(form)}
          onClose={() => setDialog(CLOSED)}
        />
      ) : null}
      {dialog.kind === 'archive' && opened ? (
        <ArchiveScenarioModal
          name={opened.nome}
          busy={dialog.busy}
          error={dialog.error}
          onConfirm={() => void archive()}
          onClose={() => setDialog(CLOSED)}
        />
      ) : null}
    </section>
  );
}
