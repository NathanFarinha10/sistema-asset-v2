'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { DateInput, Field, Select, TextInput } from '@/shared/components/ui/Field';

import { ASSET_YIELDS, BENCHMARKS, CLASS_KINDS, type Premissas } from '../schemas/product.schemas';
import { CLASS_KIND_LABELS, YIELD_LABELS } from '../utils/productView';

type Classe = Premissas['classes'][number];
type Ativo = Premissas['ativos'][number];

/** Número digitado (aceita vírgula); vazio vira 0. */
const toNumber = (text: string) => {
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

function NumberField({
  label,
  value,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      <TextInput
        type="number"
        step="any"
        className="tnum"
        value={Number.isFinite(value) ? value : 0}
        disabled={disabled}
        onChange={(event) => onChange(toNumber(event.target.value))}
      />
    </Field>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

const nextId = (prefix: string, ids: string[]) => {
  let i = ids.length + 1;
  while (ids.includes(`${prefix}${i}`)) i += 1;
  return `${prefix}${i}`;
};

/**
 * As premissas da simulação, em grupos: horizonte e mercado, classes, carteira, taxas e custos,
 * distribuição. O FII tem classe única; o FIDC, sênior, mezanino e subordinada.
 */
export function AssumptionsForm({
  value,
  onChange,
  disabled,
}: {
  value: Premissas;
  onChange: (value: Premissas) => void;
  disabled?: boolean;
}) {
  const set = (change: Partial<Premissas>) => onChange({ ...value, ...change });
  const setClass = (index: number, change: Partial<Classe>) =>
    set({ classes: value.classes.map((c, i) => (i === index ? { ...c, ...change } : c)) });
  const setAsset = (index: number, change: Partial<Ativo>) =>
    set({ ativos: value.ativos.map((a, i) => (i === index ? { ...a, ...change } : a)) });
  const isFii = value.tipo === 'FII';

  return (
    <fieldset disabled={disabled} className="flex flex-col gap-6">
      <Card title="Horizonte e mercado">
        <Grid>
          <NumberField
            label="Horizonte (meses)"
            value={value.horizonte_meses}
            onChange={(n) => set({ horizonte_meses: Math.max(1, Math.round(n)) })}
          />
          <Field label="Início">
            <DateInput
              value={value.data_inicio}
              onChange={(event) => set({ data_inicio: event.target.value })}
            />
          </Field>
          <NumberField
            label="CDI (% a.a.)"
            value={value.cdi_aa}
            onChange={(n) => set({ cdi_aa: n })}
            hint="Fixo no horizonte."
          />
          <NumberField
            label="IPCA (% a.a.)"
            value={value.ipca_aa}
            onChange={(n) => set({ ipca_aa: n })}
          />
        </Grid>
      </Card>

      <Card
        title="Classes"
        description="A meta é o índice mais o spread (no prefixado, a taxa). A subordinada fica com o resíduo da cascata."
        actions={
          isFii ? null : (
            <Button
              size="sm"
              onClick={() =>
                set({
                  classes: [
                    ...value.classes,
                    {
                      id: nextId(
                        'classe',
                        value.classes.map((c) => c.id)
                      ),
                      nome: 'Nova classe',
                      tipo: 'mezanino',
                      indice: 'CDI',
                      spread: 0,
                      capital_inicial: 0,
                      captacao_mensal: 0,
                      meses_de_captacao: 0,
                    },
                  ],
                })
              }
            >
              Nova classe
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-4">
          {value.classes.map((c, index) => (
            <div key={c.id} className="flex flex-col gap-3 rounded-md border border-hairline p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-body-md text-ink-heading">{c.nome || 'Classe'}</span>
                {value.classes.length > 1 ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Remover a classe ${c.nome}`}
                    onClick={() => set({ classes: value.classes.filter((_, i) => i !== index) })}
                  >
                    Remover
                  </Button>
                ) : null}
              </div>
              <Grid>
                <Field label="Nome">
                  <TextInput
                    value={c.nome}
                    onChange={(event) => setClass(index, { nome: event.target.value })}
                  />
                </Field>
                <Field label="Tipo">
                  <Select
                    value={c.tipo}
                    onChange={(event) => {
                      const tipo = CLASS_KINDS.find((k) => k === event.target.value);
                      if (tipo) setClass(index, { tipo });
                    }}
                  >
                    {CLASS_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {CLASS_KIND_LABELS[k]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Índice">
                  <Select
                    value={c.indice}
                    onChange={(event) => {
                      const indice = BENCHMARKS.find((b) => b === event.target.value);
                      if (indice) setClass(index, { indice });
                    }}
                  >
                    {BENCHMARKS.map((b) => (
                      <option key={b} value={b}>
                        {b === 'PRE' ? 'Prefixado' : b}
                      </option>
                    ))}
                  </Select>
                </Field>
                <NumberField
                  label={c.indice === 'PRE' ? 'Taxa (% a.a.)' : 'Spread (% a.a.)'}
                  value={c.spread}
                  onChange={(n) => setClass(index, { spread: n })}
                />
                <NumberField
                  label="Capital inicial (R$)"
                  value={c.capital_inicial}
                  onChange={(n) => setClass(index, { capital_inicial: n })}
                />
                <NumberField
                  label="Captação mensal (R$)"
                  value={c.captacao_mensal}
                  onChange={(n) => setClass(index, { captacao_mensal: n })}
                />
                <NumberField
                  label="Meses de captação"
                  value={c.meses_de_captacao}
                  onChange={(n) =>
                    setClass(index, { meses_de_captacao: Math.max(0, Math.round(n)) })
                  }
                />
              </Grid>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Carteira"
        description="Alocação percentual, reequilibrada todo mês; o que não está alocado fica em caixa."
        actions={
          <Button
            size="sm"
            onClick={() =>
              set({
                ativos: [
                  ...value.ativos,
                  {
                    id: nextId(
                      'a',
                      value.ativos.map((a) => a.id)
                    ),
                    nome: 'Novo ativo',
                    peso: 0,
                    rendimento: 'cdi_mais',
                    spread: 0,
                    perda_aa: 0,
                  },
                ],
              })
            }
          >
            Novo ativo
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          <Grid>
            <NumberField
              label="Alocado em carteira (%)"
              value={value.alocacao_pct}
              onChange={(n) => set({ alocacao_pct: n })}
            />
            <NumberField
              label="Caixa rende (% do CDI)"
              value={value.caixa_pct_cdi}
              onChange={(n) => set({ caixa_pct_cdi: n })}
            />
            {isFii ? (
              <NumberField
                label="Valorização (% a.a.)"
                value={value.valorizacao_aa}
                onChange={(n) => set({ valorizacao_aa: n })}
              />
            ) : null}
          </Grid>
          {value.ativos.map((a, index) => (
            <div key={a.id} className="flex flex-col gap-3 rounded-md border border-hairline p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-body-md text-ink-heading">{a.nome || 'Ativo'}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Remover o ativo ${a.nome}`}
                  onClick={() => set({ ativos: value.ativos.filter((_, i) => i !== index) })}
                >
                  Remover
                </Button>
              </div>
              <Grid>
                <Field label="Nome">
                  <TextInput
                    value={a.nome}
                    onChange={(event) => setAsset(index, { nome: event.target.value })}
                  />
                </Field>
                <NumberField
                  label="Peso"
                  value={a.peso}
                  onChange={(n) => setAsset(index, { peso: n })}
                  hint="Relativo aos demais ativos."
                />
                <Field label="Rendimento">
                  <Select
                    value={a.rendimento}
                    onChange={(event) => {
                      const rendimento = ASSET_YIELDS.find((y) => y === event.target.value);
                      if (rendimento) setAsset(index, { rendimento });
                    }}
                  >
                    {ASSET_YIELDS.map((y) => (
                      <option key={y} value={y}>
                        {YIELD_LABELS[y]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <NumberField
                  label={a.rendimento === 'pre' ? 'Taxa (% a.a.)' : 'Spread (% a.a.)'}
                  value={a.spread}
                  onChange={(n) => setAsset(index, { spread: n })}
                />
                <NumberField
                  label="Perda (% a.a.)"
                  value={a.perda_aa}
                  onChange={(n) => setAsset(index, { perda_aa: n })}
                />
              </Grid>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Taxas e custos" description="Taxas em % a.a. sobre o PL; custos em reais.">
        <Grid>
          <NumberField
            label="Administração (% a.a.)"
            value={value.taxa_administracao_aa}
            onChange={(n) => set({ taxa_administracao_aa: n })}
          />
          <NumberField
            label="Gestão (% a.a.)"
            value={value.taxa_gestao_aa}
            onChange={(n) => set({ taxa_gestao_aa: n })}
          />
          <NumberField
            label="Custódia (% a.a.)"
            value={value.taxa_custodia_aa}
            onChange={(n) => set({ taxa_custodia_aa: n })}
          />
          <NumberField
            label="Performance (%)"
            value={value.taxa_performance_pct}
            onChange={(n) => set({ taxa_performance_pct: n })}
          />
          <Field label="Índice da performance">
            <Select
              value={value.indice_performance}
              onChange={(event) => {
                const v = (['CDI', 'IPCA', 'PRE', 'nenhum'] as const).find(
                  (x) => x === event.target.value
                );
                if (v) set({ indice_performance: v });
              }}
            >
              <option value="nenhum">Sem performance</option>
              <option value="CDI">CDI</option>
              <option value="IPCA">IPCA</option>
            </Select>
          </Field>
          <NumberField
            label="Auditoria (R$/mês)"
            value={value.custo_auditoria_mes}
            onChange={(n) => set({ custo_auditoria_mes: n })}
          />
          <NumberField
            label="Outros custos (R$/mês)"
            value={value.custo_outros_mes}
            onChange={(n) => set({ custo_outros_mes: n })}
          />
          <NumberField
            label="Estruturação (R$, no mês 1)"
            value={value.custo_estruturacao}
            onChange={(n) => set({ custo_estruturacao: n })}
          />
        </Grid>
      </Card>

      <Card title="Distribuição">
        <Grid>
          <Field label="Distribui todo mês">
            <Select
              value={value.distribui_mensalmente ? 'sim' : 'nao'}
              onChange={(event) => set({ distribui_mensalmente: event.target.value === 'sim' })}
            >
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </Select>
          </Field>
          <NumberField
            label="Do resultado (%)"
            value={value.percentual_distribuido}
            onChange={(n) => set({ percentual_distribuido: n })}
            disabled={!value.distribui_mensalmente}
          />
        </Grid>
      </Card>
    </fieldset>
  );
}
