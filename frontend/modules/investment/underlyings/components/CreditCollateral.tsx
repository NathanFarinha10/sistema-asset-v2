'use client';

import { useState } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { DataTable } from '@/shared/components/ui/DataTable';
import { DateInput, Field, Select, TextArea, TextInput } from '@/shared/components/ui/Field';
import { FactList, PanelSection } from '@/shared/components/ui/FactList';
import { FiguresBand } from '@/shared/components/ui/FiguresBand';
import { formatCurrency, formatDate, formatNumber } from '@/shared/utils/format';

import type { CreditDetail } from '../schemas/credit.schemas';
import {
  addTransfer,
  reverseTransfer,
  saveCollateral,
  type CollateralInput,
} from '../services/credit.service';
import { formatPoints, parseDecimal } from '../utils/creditView';

import { ActionModal, requireReason } from '@/shared/components/ui/ActionModal';

const todayIso = () => new Date().toISOString().slice(0, 10);

/** Vazio é "não mexer"; um número que não se lê é erro (nunca zero). */
function numberField(text: string, label: string): number | null {
  if (!text.trim()) return null;
  const value = parseDecimal(text);
  if (value === null) throw new Error(`${label}: informe um número (aceita vírgula decimal).`);
  return value;
}

const text = (value: number | null) => (value === null ? '' : String(value).replace('.', ','));

function ParametersModal({
  creditId,
  collateral,
  onClose,
  onDone,
}: {
  creditId: string;
  collateral: CreditDetail['lastro']['colateral'];
  onClose: () => void;
  onDone: () => void;
}) {
  const [retention, setRetention] = useState(collateral.tem_retencao ? 'sim' : 'nao');
  const [initial, setInitial] = useState(text(collateral.colateral_inicial));
  const [target, setTarget] = useState(text(collateral.ltv_alvo));
  const [months, setMonths] = useState(String(collateral.janela_meses));
  const [next, setNext] = useState(collateral.proxima_reavaliacao ?? '');
  const [reason, setReason] = useState('');

  const submit = async () => {
    const body: CollateralInput = {
      tem_retencao: retention === 'sim',
      colateral_inicial: numberField(initial, 'Colateral inicial') ?? 0,
      ltv_alvo: numberField(target, 'LTV-alvo'),
      janela_meses: numberField(months, 'Janela'),
      proxima_reavaliacao: next || null,
      motivo: requireReason(reason),
    };
    await saveCollateral(creditId, body);
  };

  return (
    <ActionModal
      title="Parâmetros do colateral"
      subtitle="Controle interno: a servicer não manda. O retido é o inicial menos os repasses."
      submitLabel="Gravar"
      onSubmit={submit}
      onDone={onDone}
      onClose={onClose}
    >
      <Field label="A CCI tem retenção de colateral?" hint="Vale mesmo com tudo devolvido.">
        <Select value={retention} onChange={(event) => setRetention(event.target.value)}>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
        </Select>
      </Field>
      <Field label="Colateral retido inicial (R$)" hint="Antes de qualquer repasse.">
        <TextInput
          className="tnum"
          inputMode="decimal"
          value={initial}
          onChange={(event) => setInitial(event.target.value)}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="LTV-alvo (%)" hint="Padrão: 70.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </Field>
        <Field label="Janela de reavaliação (meses)" hint="Padrão: 3.">
          <TextInput
            className="tnum"
            inputMode="numeric"
            value={months}
            onChange={(event) => setMonths(event.target.value)}
          />
        </Field>
      </div>
      <Field label="Próxima reavaliação">
        <DateInput value={next} onChange={(event) => setNext(event.target.value)} />
      </Field>
      <Field label="Motivo" hint="Pelo menos 5 caracteres.">
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionModal>
  );
}

function PropertyModal({
  creditId,
  property,
  onClose,
  onDone,
}: {
  creditId: string;
  property: CreditDetail['lastro']['imovel'];
  onClose: () => void;
  onDone: () => void;
}) {
  const [forced, setForced] = useState(text(property.valor_venda_forcada));
  const [appraisal, setAppraisal] = useState(property.data_laudo ?? '');
  const [state, setState] = useState(property.uf ?? '');
  const [location, setLocation] = useState(property.localizacao ?? '');
  const [typology, setTypology] = useState(property.tipologia ?? '');
  const [area, setArea] = useState(text(property.area_m2));
  const [folder, setFolder] = useState(property.pasta_url ?? '');
  const [reason, setReason] = useState('');

  const submit = async () => {
    const uf = state.trim();
    if (uf && !/^[A-Za-z]{2}$/.test(uf)) throw new Error('A UF tem duas letras.');
    await saveCollateral(creditId, {
      valor_venda_forcada: numberField(forced, 'Valor de venda forçada'),
      data_laudo: appraisal || null,
      uf: uf || null,
      localizacao: location.trim() || null,
      tipologia: typology || null,
      area_m2: numberField(area, 'Área'),
      pasta_url: folder.trim() || null,
      motivo: requireReason(reason),
    });
  };

  return (
    <ActionModal
      title="Imóvel e laudo"
      subtitle="Dados do laudo e da pasta do ativo. O valor de mercado da garantia vem da servicer."
      submitLabel="Gravar"
      onSubmit={submit}
      onDone={onDone}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Valor de venda forçada (R$)" hint="Liquidação forçada do laudo.">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={forced}
            onChange={(event) => setForced(event.target.value)}
          />
        </Field>
        <Field label="Data do laudo">
          <DateInput value={appraisal} onChange={(event) => setAppraisal(event.target.value)} />
        </Field>
        <Field label="UF">
          <TextInput
            maxLength={2}
            value={state}
            onChange={(event) => setState(event.target.value.toUpperCase())}
          />
        </Field>
        <Field label="Área (m²)">
          <TextInput
            className="tnum"
            inputMode="decimal"
            value={area}
            onChange={(event) => setArea(event.target.value)}
          />
        </Field>
      </div>
      <Field label="Localização">
        <TextInput value={location} onChange={(event) => setLocation(event.target.value)} />
      </Field>
      <Field label="Tipologia">
        <Select value={typology} onChange={(event) => setTypology(event.target.value)}>
          <option value="">Sem tipologia</option>
          {['Home Equity', 'Financiamento', property.tipologia]
            .filter((value, index, all): value is string => !!value && all.indexOf(value) === index)
            .map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
        </Select>
      </Field>
      <Field label="Link da pasta do ativo" hint="Só http ou https.">
        <TextInput value={folder} onChange={(event) => setFolder(event.target.value)} />
      </Field>
      <Field label="Motivo" hint="Pelo menos 5 caracteres.">
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionModal>
  );
}

function TransferModal({
  creditId,
  retained,
  onClose,
  onDone,
}: {
  creditId: string;
  retained: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const [date, setDate] = useState(todayIso);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const submit = async () => {
    const value = parseDecimal(amount);
    if (value === null || value <= 0) throw new Error('Informe o valor do repasse.');
    if (value > retained + 0.005) {
      throw new Error(`O repasse é maior que o colateral retido (${formatCurrency(retained)}).`);
    }
    if (!date) throw new Error('Informe a data do repasse.');
    await addTransfer(creditId, { data: date, valor: value, nota: note.trim() || null });
  };

  return (
    <ActionModal
      title="Registrar repasse"
      subtitle={`Devolução de colateral retido. Retido hoje: ${formatCurrency(retained)}.`}
      submitLabel="Registrar"
      onSubmit={submit}
      onDone={onDone}
      onClose={onClose}
    >
      <Field label="Data do repasse" hint="Não pode ser futura.">
        <DateInput
          value={date}
          max={todayIso()}
          onChange={(event) => setDate(event.target.value)}
        />
      </Field>
      <Field label="Valor (R$)">
        <TextInput
          className="tnum"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      <Field label="Nota (opcional)">
        <TextArea value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
    </ActionModal>
  );
}

function ReverseTransferModal({
  creditId,
  transferId,
  label,
  onClose,
  onDone,
}: {
  creditId: string;
  transferId: string;
  label: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <ActionModal
      title={`Estornar o repasse ${label}`}
      subtitle="O repasse continua no histórico, marcado como estornado, e o colateral retido volta."
      submitLabel="Estornar"
      onSubmit={async () => reverseTransfer(creditId, transferId, requireReason(reason))}
      onDone={onDone}
      onClose={onClose}
    >
      <Field label="Motivo" hint="Pelo menos 5 caracteres.">
        <TextArea value={reason} onChange={(event) => setReason(event.target.value)} />
      </Field>
    </ActionModal>
  );
}

type Dialog = 'parametros' | 'imovel' | 'repasse' | { reverse: string; label: string } | null;

/**
 * O colateral retido e o imóvel: o que a casa retém como reforço de garantia, o extrato de repasses
 * e os dados do laudo. É controle do analista; o LTV que o motor usa soma o colateral retido à
 * garantia (uma definição só, ADR 0008).
 */
export function CollateralPanel({
  detail,
  canManage,
  onChanged,
}: {
  detail: CreditDetail;
  canManage: boolean;
  onChanged: () => void;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const credit = detail.lastro;
  const c = credit.colateral;
  const p = credit.imovel;
  const close = () => setDialog(null);

  return (
    <div className="flex flex-col gap-6">
      <FiguresBand
        figures={[
          {
            label: 'Colateral retido',
            value: formatCurrency(c.colateral_retido),
            context: c.tem_retencao
              ? `Inicial ${formatCurrency(c.colateral_inicial)}`
              : 'Sem retenção neste contrato',
          },
          {
            label: 'Necessário para o alvo',
            value: c.necessario === null ? '—' : formatCurrency(c.necessario),
            context: `Alvo de LTV ${formatPoints(c.ltv_alvo, 0)}`,
          },
          {
            label: 'Excedente liberável',
            value: c.excedente === null ? '—' : formatCurrency(c.excedente),
            context:
              c.proxima_reavaliacao !== null
                ? `Reavaliar em ${formatDate(c.proxima_reavaliacao)}`
                : `Janela de ${formatNumber(c.janela_meses)} meses`,
          },
          {
            label: 'LTV com colateral',
            value: formatPoints(c.ltv_com_colateral),
            context: `Só o imóvel: ${formatPoints(c.ltv_do_imovel)}`,
          },
        ]}
      />

      <PanelSection title="Extrato de repasses">
        {canManage ? (
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDialog('parametros')}>
              Parâmetros
            </Button>
            <Button
              variant="secondary"
              disabled={c.colateral_retido <= 0}
              onClick={() => setDialog('repasse')}
            >
              Registrar repasse
            </Button>
          </div>
        ) : null}
        <DataTable
          caption="Repasses de colateral"
          rows={c.repasses}
          getRowKey={(row) => row.id}
          emptyMessage={
            c.tem_retencao
              ? 'Nenhum repasse registrado.'
              : 'Esta CCI não tem colateral retido. Os parâmetros o ligam, se houver.'
          }
          columns={[
            { key: 'data', header: 'Data', numeric: true, render: (row) => formatDate(row.data) },
            {
              key: 'valor',
              header: 'Repassado',
              numeric: true,
              render: (row) => formatCurrency(row.valor),
            },
            {
              key: 'saldo',
              header: 'Retido depois',
              numeric: true,
              render: (row) => formatCurrency(row.saldo),
            },
            { key: 'nota', header: 'Nota', render: (row) => row.nota },
            ...(canManage
              ? [
                  {
                    key: 'acao',
                    header: 'Ação',
                    render: (row: (typeof c.repasses)[number]) => (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Estornar o repasse de ${formatDate(row.data)}`}
                        onClick={() =>
                          setDialog({ reverse: row.id, label: `de ${formatDate(row.data)}` })
                        }
                      >
                        Estornar
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
        />
        <p className="text-caption text-ink-mute">
          O colateral necessário é o saldo dividido pelo LTV-alvo, menos o valor do imóvel; o que
          passa disso pode ser devolvido na próxima reavaliação. Sem laudo, nada se exige (e não se
          conclui que dá para devolver tudo).
        </p>
      </PanelSection>

      <PanelSection title="Imóvel e laudo">
        {canManage ? (
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setDialog('imovel')}>
              Editar imóvel
            </Button>
          </div>
        ) : null}
        <FactList
          items={[
            [
              'Valor de mercado (servicer)',
              credit.valor_garantia !== null ? formatCurrency(credit.valor_garantia) : null,
            ],
            [
              'Valor de venda forçada',
              p.valor_venda_forcada !== null ? formatCurrency(p.valor_venda_forcada) : null,
            ],
            [
              'LTV na venda forçada',
              c.ltv_venda_forcada !== null ? formatPoints(c.ltv_venda_forcada) : null,
            ],
            [
              'Deságio da venda forçada',
              c.desagio_venda_forcada !== null ? formatPoints(c.desagio_venda_forcada) : null,
            ],
            ['Data do laudo', p.data_laudo ? formatDate(p.data_laudo) : null],
            ['UF', p.uf],
            ['Localização', p.localizacao],
            ['Tipologia', p.tipologia],
            ['Área', p.area_m2 !== null ? `${formatNumber(p.area_m2, 2)} m²` : null],
            [
              'Pasta do ativo',
              p.pasta_url ? (
                <a
                  key="pasta"
                  href={p.pasta_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline-offset-2 hover:underline"
                >
                  Abrir a pasta
                </a>
              ) : null,
            ],
          ]}
        />
      </PanelSection>

      {dialog === 'parametros' ? (
        <ParametersModal creditId={credit.id} collateral={c} onClose={close} onDone={onChanged} />
      ) : null}
      {dialog === 'imovel' ? (
        <PropertyModal creditId={credit.id} property={p} onClose={close} onDone={onChanged} />
      ) : null}
      {dialog === 'repasse' ? (
        <TransferModal
          creditId={credit.id}
          retained={c.colateral_retido}
          onClose={close}
          onDone={onChanged}
        />
      ) : null}
      {dialog !== null && typeof dialog === 'object' ? (
        <ReverseTransferModal
          creditId={credit.id}
          transferId={dialog.reverse}
          label={dialog.label}
          onClose={close}
          onDone={onChanged}
        />
      ) : null}
    </div>
  );
}
