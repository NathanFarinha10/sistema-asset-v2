import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { NotificationBell, type NotificationItem } from '@/shared/components/ui/NotificationBell';

const meta: Meta = {
  title: 'Componentes/NotificationBell',
  parameters: { layout: 'fullscreen' },
};
export default meta;

const ITEMS: NotificationItem[] = [
  {
    id: 'item:1:atrasada',
    kind: 'Tarefa',
    title: 'Enviar o informe mensal do fundo',
    detail: 'Venceu em 25/11 · Sua tarefa',
    href: '#',
    severity: 'alta',
    read: false,
  },
  {
    id: 'item:2:vence_hoje',
    kind: 'Evento',
    title: 'Agenda · Demonstrações financeiras: Fundo Alfa',
    detail: 'Vence hoje · Com você',
    href: '#',
    severity: 'alta',
    read: false,
  },
  {
    id: 'lembrete:5',
    kind: 'Lembrete',
    title: 'Conferir o anexo do informe',
    detail: 'Lembrete: 2 dias úteis antes do prazo · Vence em 01/12',
    href: '#',
    severity: 'media',
    read: false,
    actions: [
      { id: 'adiar', label: 'Lembrar amanhã' },
      { id: 'dispensar', label: 'Dispensar' },
    ],
  },
  {
    id: 'aprovacao:3',
    kind: 'Aprovação',
    title: 'Estorno: Boleta 12',
    detail: 'Aguardando a sua aprovação · pedido por Ana',
    href: '#',
    severity: 'media',
    read: false,
  },
  {
    id: 'pedido:4:aprovado',
    kind: 'Aprovação',
    title: 'Estorno: Boleta 9',
    detail: 'Seu pedido foi aprovado por Bia',
    href: '#',
    severity: 'baixa',
    read: true,
  },
];

function Frame({ initial, error }: { initial: NotificationItem[]; error?: string }) {
  const [items, setItems] = useState(initial);
  const unread = items.filter((item) => !item.read).length;
  return (
    <div className="flex min-h-[480px] justify-end bg-canvas p-6">
      <NotificationBell
        items={items}
        unreadCount={unread}
        error={error}
        onOpenItem={(item) =>
          setItems((list) => list.map((i) => (i.id === item.id ? { ...i, read: true } : i)))
        }
        // Adiar e dispensar tiram o aviso da lista, como o servidor faz ao recarregar.
        onItemAction={(item) => setItems((list) => list.filter((i) => i.id !== item.id))}
        onMarkAllRead={() => setItems((list) => list.map((i) => ({ ...i, read: true })))}
        onClearRead={() => setItems((list) => list.filter((i) => !i.read))}
      />
    </div>
  );
}

export const ComAlertas: StoryObj = {
  name: 'Com alertas (abra o sino)',
  render: () => <Frame initial={ITEMS} />,
};

export const SemAlertas: StoryObj = {
  name: 'Sem alertas',
  render: () => <Frame initial={[]} />,
};

export const ComErro: StoryObj = {
  name: 'Erro ao carregar',
  render: () => <Frame initial={[]} error="Não foi possível carregar as notificações." />,
};
