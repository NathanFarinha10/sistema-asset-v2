import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CheckSquare,
  Cog,
  Contact,
  LayoutDashboard,
  Target,
  UserRound,
  Users2,
} from 'lucide-react';
import { useState } from 'react';

import { AtmosphericBand } from '@/shared/components/ui/AtmosphericBand';
import { Breadcrumb } from '@/shared/components/ui/Breadcrumb';
import { Button } from '@/shared/components/ui/Button';
import { CommandPalette } from '@/shared/components/ui/CommandPalette';
import { ContextPanel } from '@/shared/components/ui/ContextPanel';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { MesaSelector } from '@/shared/components/ui/MesaSelector';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { ReferenceDatePicker } from '@/shared/components/ui/ReferenceDatePicker';
import { SectionBand } from '@/shared/components/ui/SectionBand';
import { Sidebar } from '@/shared/components/ui/Sidebar';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';

const meta: Meta = { title: 'Componentes/Casca', parameters: { layout: 'fullscreen' } };
export default meta;

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard Geral', href: '#', icon: <LayoutDashboard size={18} /> },
  { id: 'atividades', label: 'Atividades', href: '#', icon: <CheckSquare size={18} /> },
  { id: 'cadastro', label: 'Cadastro', href: '#', icon: <Contact size={18} /> },
  { id: 'oportunidades', label: 'Oportunidades', href: '#', icon: <Target size={18} /> },
  { id: 'operacao', label: 'Operação', href: '#', icon: <Cog size={18} /> },
  { id: 'gestao', label: 'Gestão', href: '#', icon: <Users2 size={18} /> },
];

const MESAS = [
  { id: 'credito', label: 'Crédito privado' },
  { id: 'real-estate', label: 'Real estate' },
];

const userMenu = (
  <div className="flex items-center gap-2 px-2 text-body-md">
    <UserRound size={16} />
    <span>Pessoa Exemplo</span>
  </div>
);

export const BarraLateral: StoryObj = {
  name: 'Sidebar',
  render: () => {
    const [collapsed, setCollapsed] = useState(false);
    return (
      <div className="h-[640px]">
        <Sidebar
          sections={SECTIONS}
          activeId="operacao"
          onSearch={() => undefined}
          userMenu={userMenu}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
        />
      </div>
    );
  },
};

export const FaixaDaSecao: StoryObj = {
  name: 'SectionBand em dois níveis, com mesa e data',
  render: () => {
    const [mesa, setMesa] = useState<string | null>('credito');
    const [date, setDate] = useState('2026-09-30');
    return (
      <SectionBand
        sectionLabel="Operação"
        activePageId="fundos"
        controls={
          <>
            <MesaSelector mesas={MESAS} value={mesa} onChange={setMesa} />
            <ReferenceDatePicker
              value={date}
              today="2026-11-03"
              onChange={setDate}
              onKnownAtChange={() => undefined}
            />
          </>
        }
        groups={[
          {
            label: 'Carteiras',
            pages: [
              { id: 'fundos', label: 'Fundos', href: '#' },
              { id: 'ativos', label: 'Ativos', href: '#' },
              { id: 'portfolios', label: 'Portfólios', href: '#' },
              { id: 'cotistas', label: 'Cotistas', href: '#' },
            ],
          },
          { label: 'Mesas', pages: [{ id: 'mesas', label: 'Visão das Mesas', href: '#' }] },
          {
            label: 'Backoffice',
            pages: [
              { id: 'fechamento', label: 'Fechamento do Dia', href: '#' },
              { id: 'ingestao', label: 'Ingestão e Reconciliação', href: '#' },
              { id: 'passivo', label: 'Passivo', href: '#', comingSoon: true },
            ],
          },
        ]}
      />
    );
  },
};

export const FaixaDeUmNivel: StoryObj = {
  name: 'SectionBand de um nível (sem grupos nomeados)',
  render: () => (
    <SectionBand
      sectionLabel="Cadastro"
      activePageId="instrumentos"
      groups={[
        {
          label: null,
          pages: [
            { id: 'instrumentos', label: 'Instrumentos', href: '#' },
            { id: 'emissores', label: 'Emissores', href: '#' },
            { id: 'pessoas', label: 'Pessoas', href: '#', comingSoon: true },
          ],
        },
      ]}
    />
  ),
};

export const Cabecalhos: StoryObj = {
  name: 'PageHeader, EntityHeader e Breadcrumb',
  render: () => (
    <div className="flex flex-col gap-10 bg-canvas-soft p-8">
      <PageHeader
        title="Fundos"
        question="Como está cada fundo hoje (PL, cota, retorno, estado do dia)?"
        badges={<Pill tone="gold">Rascunho</Pill>}
        actions={
          <>
            <Button variant="secondary" disabled>
              Exportar
            </Button>
            <Button variant="primary" disabled>
              Novo fundo
            </Button>
          </>
        }
      />
      <EntityHeader
        path={[
          { label: 'Gestora Exemplo', href: '#' },
          { label: 'Fundo Exemplo FIM', href: '#' },
          { label: 'CRI Exemplo' },
        ]}
        name="CRI Exemplo"
        seals={
          <>
            <Pill>CRI</Pill>
            <Pill>Crédito privado</Pill>
            <StatusSeal status="official" />
          </>
        }
        primaryAction={
          <Button variant="primary" disabled>
            Nova operação
          </Button>
        }
      />
      <Breadcrumb items={[{ label: 'Gestora', href: '#' }, { label: 'Fundo' }]} />
    </div>
  ),
};

export const PainelDeContexto: StoryObj = {
  name: 'ContextPanel (visível a partir de 1440px)',
  render: () => (
    <div className="flex bg-canvas-soft p-8">
      <div className="flex-1" />
      <ContextPanel
        className="flex"
        sections={[
          { title: 'Quem detém', items: ['Fundo Exemplo FIM · 12,4% do PL'] },
          { title: 'Eventos próximos', items: ['15/10/2026 · Juros (exemplo)'] },
          { title: 'Pendências', items: [], emptyText: 'Nenhuma pendência aberta.' },
        ]}
      />
    </div>
  ),
};

export const FaixaAtmosferica: StoryObj = {
  name: 'AtmosphericBand',
  render: () => (
    <div className="bg-canvas-soft p-8">
      <AtmosphericBand>
        <p className="micro-cap opacity-80">Visão da gestora</p>
        <p className="mt-2 text-display-xl">Bom dia</p>
      </AtmosphericBand>
    </div>
  ),
};

export const Busca: StoryObj = {
  name: 'CommandPalette (Ctrl+K)',
  render: () => {
    const [open, setOpen] = useState(true);
    return (
      <div className="p-8">
        <Button onClick={() => setOpen(true)}>Abrir busca</Button>
        <CommandPalette
          open={open}
          onOpenChange={setOpen}
          onSelect={() => undefined}
          items={[
            { id: 't1', label: 'Fundos', group: 'Telas', href: '#', keywords: 'Operação' },
            { id: 't2', label: 'Reconciliação', group: 'Telas', href: '#', keywords: 'Backoffice' },
            { id: 'f1', label: 'Fundo Exemplo FIM', group: 'Fundos', href: '#' },
            { id: 'a1', label: 'CRI Exemplo', group: 'Ativos', href: '#', keywords: 'exemplo' },
          ]}
        />
      </div>
    );
  },
};
