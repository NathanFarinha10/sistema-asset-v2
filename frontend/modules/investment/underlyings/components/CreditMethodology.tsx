'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { Pill } from '@/shared/components/ui/Pill';
import { ErrorState, LoadingSkeleton } from '@/shared/components/ui/States';
import { useRemote } from '@/shared/lib/useRemote';
import { formatDate, formatNumber } from '@/shared/utils/format';

import type { Methodology } from '../schemas/credit.schemas';
import {
  getMethodology,
  getMethodologyVersions,
  proposeMethodology,
  type MethodologyProposal,
} from '../services/credit.service';
import { formatPoints, parseDecimal, sourceLabel } from '../utils/creditView';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';

const loadMethodology = () => getMethodology();
const loadVersions = () => getMethodologyVersions();

const percentText = (value: number) => String(value).replace('.', ',');

/** Só vai o que mudou; o resto da metodologia fica como está. */
function ProposalModal({
  methodology,
  onClose,
  onDone,
}: {
  methodology: Methodology;
  onClose: () => void;
  onDone: () => void;
}) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [coverage, setCoverage] = useState(percentText(methodology.cobertura_minima * 100));
  const [maxDays, setMaxDays] = useState(String(methodology.elegibilidade.atraso_maximo_dias));
  const [maxLtv, setMaxLtv] = useState(percentText(methodology.elegibilidade.ltv_maximo));
  const [contagion, setContagion] = useState(
    methodology.arrasto_por_veiculo ? 'veiculo' : 'carteira'
  );
  const [pcts, setPcts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      methodology.regua_de_provisao.map((band) => [band.id, percentText(band.percentual)])
    )
  );
  const [reason, setReason] = useState('');
  const [changes, setChanges] = useState<string[]>([]);

  const submit = async () => {
    if (!label.trim()) throw new Error('Dê um rótulo à versão (por exemplo, 1.1).');
    const body: MethodologyProposal = {
      versao: label.trim(),
      descricao: description.trim() || null,
      motivo: requireReason(reason),
    };
    const number = (text: string, name: string) => {
      const value = parseDecimal(text);
      if (value === null) throw new Error(`${name}: informe um número.`);
      return value;
    };
    const newCoverage = number(coverage, 'Cobertura mínima') / 100;
    if (newCoverage < 0 || newCoverage > 1) throw new Error('A cobertura vai de 0 a 100%.');
    if (Math.abs(newCoverage - methodology.cobertura_minima) > 1e-9) {
      body.cobertura_minima = newCoverage;
    }
    const days = number(maxDays, 'Atraso máximo');
    if (days !== methodology.elegibilidade.atraso_maximo_dias) body.atraso_maximo_dias = days;
    const ltv = number(maxLtv, 'LTV máximo');
    if (ltv !== methodology.elegibilidade.ltv_maximo) body.ltv_maximo = ltv;
    if ((contagion === 'veiculo') !== methodology.arrasto_por_veiculo) {
      body.arrasto_por_veiculo = contagion === 'veiculo';
    }
    const changed: Record<string, number> = {};
    for (const band of methodology.regua_de_provisao) {
      const value = number(pcts[band.id] ?? '', `Faixa ${band.rotulo}`);
      if (value < 0 || value > 100) throw new Error(`Faixa ${band.rotulo}: de 0 a 100%.`);
      if (value !== band.percentual) changed[band.id] = value;
    }
    if (Object.keys(changed).length > 0) body.percentuais_da_regua = changed;
    if (Object.keys(body).length === 3) {
      throw new Error('Mude pelo menos um parâmetro: a proposta não altera nada.');
    }
    const result = await proposeMethodology(body);
    setChanges(result.mudancas);
    return {
      message: `Pedido aberto com ${result.mudancas.length} mudança(s). A versão só passa a valer depois que outra pessoa aprovar.`,
      approval: true,
    };
  };

  return (
    <ActionModal
      title="Propor nova versão da metodologia"
      subtitle="Muda só os parâmetros abaixo; pilares, curvas e tetos mudam por revisão da metodologia."
      submitLabel="Pedir aprovação"
      onSubmit={submit}
      onDone={onDone}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Rótulo da versão" hint={`A vigente é ${methodology.versao}.`}>
          <TextInput value={label} onChange={(event) => setLabel(event.target.value)} />
        </Field>
        <Field label="Cobertura mínima do rating (%)" hint="Abaixo disso o rating é preliminar.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={coverage}
            onChange={(event) => setCoverage(event.target.value)}
          />
        </Field>
        <Field label="Atraso máximo para elegibilidade (dias)">
          <TextInput
            className="tnum"
            inputMode="numeric"
            value={maxDays}
            onChange={(event) => setMaxDays(event.target.value)}
          />
        </Field>
        <Field label="LTV máximo para elegibilidade (%)">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={maxLtv}
            onChange={(event) => setMaxLtv(event.target.value)}
          />
        </Field>
      </div>
      <Field label="Arrasto do pior atraso do devedor">
        <Select value={contagion} onChange={(event) => setContagion(event.target.value)}>
          <option value="veiculo">Dentro do veículo</option>
          <option value="carteira">Na carteira inteira</option>
        </Select>
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-body-md font-medium text-ink-secondary">
          Percentual de provisão por faixa (%)
        </legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {methodology.regua_de_provisao.map((band) => (
            <Field key={band.id} label={band.rotulo}>
              <TextInput
                className="tnum"
                inputMode="decimal"
                value={pcts[band.id] ?? ''}
                onChange={(event) =>
                  setPcts((current) => ({ ...current, [band.id]: event.target.value }))
                }
              />
            </Field>
          ))}
        </div>
      </fieldset>
      <Field label="Descrição (opcional)">
        <TextArea value={description} onChange={(event) => setDescription(event.target.value)} />
      </Field>
      <Field label="Motivo da mudança" hint="Pelo menos 5 caracteres.">
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
      {changes.length > 0 ? (
        <ul className="list-disc pl-5 text-body-md text-ink-secondary">
          {changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      ) : null}
    </ActionModal>
  );
}

/**
 * A metodologia de crédito vigente (versão, elegibilidade, régua de provisão), as versões e a
 * proposta de uma versão nova, que passa pelo segundo olho (aprovação em Atividades › Aprovações).
 */
export function CreditMethodology({ canManage }: { canManage: boolean }) {
  const [proposing, setProposing] = useState(false);
  const current = useRemote('vigente', loadMethodology);
  const versions = useRemote('versoes', loadVersions);

  if (current === null || current.status === 'loading') {
    return <LoadingSkeleton variant="table" rows={5} />;
  }
  if (current.status === 'error')
    return <ErrorState code={current.code}>{current.message}</ErrorState>;
  const m = current.data;

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'Versão vigente',
            value: m.versao,
            context: `Desde ${formatDate(m.vigente_desde)} · ${sourceLabel(m.fonte)}`,
          },
          {
            label: 'Cobertura mínima',
            value: formatPoints(m.cobertura_minima * 100, 0),
            context: 'Abaixo, o rating é preliminar',
          },
          {
            label: 'Elegibilidade',
            value: `${formatNumber(m.elegibilidade.atraso_maximo_dias)} d`,
            context: `LTV até ${formatPoints(m.elegibilidade.ltv_maximo, 0)}`,
          },
          {
            label: 'Arrasto',
            value: m.arrasto_por_veiculo ? 'No veículo' : 'Na carteira',
            context: 'Pior atraso do devedor contamina as outras CCIs',
          },
        ]}
      />
      {m.descricao ? <p className="text-body-md text-ink-secondary">{m.descricao}</p> : null}

      <PanelSection title="Régua de provisão">
        {canManage ? (
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setProposing(true)}>
              Nova versão
            </Button>
          </div>
        ) : null}
        <DataTable
          caption="Régua de provisão por faixa de atraso"
          rows={m.regua_de_provisao}
          getRowKey={(row) => row.id}
          density="dense"
          maxHeight={420}
          columns={[
            { key: 'faixa', header: 'Faixa', render: (row) => row.rotulo },
            {
              key: 'pct',
              header: 'Percentual',
              numeric: true,
              render: (row) => formatPoints(row.percentual),
            },
          ]}
        />
        <p className="text-caption text-ink-mute">
          A régua é calibrada, não interpolada. Mudar qualquer parâmetro é uma versão nova: pede o
          segundo olho de outra pessoa, e as execuções já gravadas continuam com a versão com que
          foram feitas.
        </p>
      </PanelSection>

      <PanelSection title="Versões">
        {versions === null || versions.status === 'loading' ? (
          <LoadingSkeleton variant="table" rows={3} />
        ) : versions.status === 'error' ? (
          <ErrorState code={versions.code}>{versions.message}</ErrorState>
        ) : (
          <DataTable
            caption="Versões da metodologia de crédito"
            rows={versions.data.versoes}
            getRowKey={(row) => row.id}
            density="dense"
            columns={[
              {
                key: 'versao',
                header: 'Versão',
                render: (row) => (
                  <span className="inline-flex items-center gap-2">
                    {row.versao}
                    {row.encerrada_em === null ? <Pill tone="gold">Vigente</Pill> : null}
                  </span>
                ),
              },
              { key: 'fonte', header: 'Origem', render: (row) => sourceLabel(row.fonte) },
              {
                key: 'desde',
                header: 'Vigência',
                numeric: true,
                render: (row) =>
                  `${formatDate(row.vigente_desde)}${row.encerrada_em ? ` a ${formatDate(row.encerrada_em)}` : ''}`,
              },
              { key: 'descricao', header: 'Descrição', render: (row) => row.descricao },
            ]}
          />
        )}
      </PanelSection>

      {proposing ? (
        <ProposalModal
          methodology={m}
          onClose={() => setProposing(false)}
          onDone={() => undefined}
        />
      ) : null}
    </div>
  );
}
