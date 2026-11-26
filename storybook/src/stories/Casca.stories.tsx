import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  CheckSquare,
  Cog,
  Contact,
  LayoutDashboard,
  Target,
  Users2,
} from 'lucide-react';
import { useState } from 'react';

import { AtmosphericBand } from '@/shared/components/ui/AtmosphericBand';
import { Breadcrumb } from '@/shared/components/ui/Breadcrumb';
import { Button } from '@/shared/components/ui/Button';
import { CommandPalette } from '@/shared/components/ui/CommandPalette';
import { ContextPanel } from '@/shared/components/ui/ContextPanel';
import { EntityHeader } from '@/shared/components/ui/EntityHeader';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Pill } from '@/shared/components/ui/Pill';
import { ReferenceDatePicker } from '@/shared/components/ui/ReferenceDatePicker';
import { SectionBand } from '@/shared/components/ui/SectionBand';
import { Sidebar } from '@/shared/components/ui/Sidebar';
import { StatusSeal } from '@/shared/components/ui/StatusSeal';
import { UserMenu } from '@/shared/components/ui/UserMenu';

const meta: Meta = { title: 'Componentes/Casca', parameters: { layout: 'fullscreen' } };
export default meta;

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', href: '#', icon: <LayoutDashboard size={18} /> },
  { id: 'atividades', label: 'Atividades', href: '#', icon: <CheckSquare size={18} /> },
  { id: 'cadastro', label: 'Cadastro', href: '#', icon: <Contact size={18} /> },
  { id: 'oportunidades', label: 'Oportunidades', href: '#', icon: <Target size={18} /> },
  { id: 'operacao', label: 'Operação', href: '#', icon: <Cog size={18} /> },
  { id: 'gestao', label: 'Gestão', href: '#', icon: <Users2 size={18} /> },
];

export const BarraLateral: StoryObj = {
  name: 'Sidebar',
  render: () => {
    // Abre recolhida, como na casca (pedido de 26/11/2026).
    const [collapsed, setCollapsed] = useState(true);
    return (
      <div className="h-[640px]">
        <Sidebar
          sections={SECTIONS}
          activeId="operacao"
          onSearch={() => undefined}
          collapsed={collapsed}
          onToggleCollapsed={() => setCollapsed((value) => !value)}
        />
      </div>
    );
  },
};

export const UsuarioEmCirculo: StoryObj = {
  name: 'UserMenu (círculo no canto superior direito)',
  render: () => (
    <div className="flex min-h-[320px] justify-end bg-canvas p-6">
      <UserMenu
        name="Pessoa Exemplo"
        roleLabel="Administrador"
        accountHref="#"
        devPanel={{ href: '#', label: 'Painel de Desenvolvimento', active: false }}
        logout={
          <button
            type="button"
            role="menuitem"
            className="flex h-9 w-full items-center gap-2 rounded-md px-3 text-left text-body-md text-ink hover:bg-canvas-soft"
          >
            Sair
          </button>
        }
      />
    </div>
  ),
};

export const DataDaPagina: StoryObj = {
  name: 'ReferenceDatePicker dentro da página (carteiras)',
  render: () => {
    const [date, setDate] = useState('2026-09-30');
    return (
      <PageHeader
        title="Fundos"
        actions={
          <ReferenceDatePicker
            value={date}
            today="2026-11-03"
            onChange={setDate}
          />
        }
      />
    );
  },
};

export const FaixaDaSecao: StoryObj = {
  name: 'SectionBand em dois níveis',
  render: () => {
    return (
      <SectionBand
        sectionLabel="Operação"
        activePageId="fundos"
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
              { id: 'nova-carteira', label: 'Nova Carteira', href: '#' },
              { id: 'trading', label: 'Trading', href: '#' },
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
          // Os dados (fundos, ativos, pessoas) vêm da API depois de uma pausa na digitação.
          onRemoteSearch={async (term) => [
            { id: 'r1', label: `Fundo achado por “${term}”`, group: 'Fundos', href: '#', keywords: '00.000.000/0001-00' },
          ]}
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
