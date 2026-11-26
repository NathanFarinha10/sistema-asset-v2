'use client';

import { useRouter } from 'next/navigation';

import { logout } from '../services/auth.service';
import { clearSession } from '../utils/session';

export function LogoutButton({
  compact = false,
  menu = false,
}: {
  compact?: boolean;
  /** Item de um menu claro (o menu do usuário), em vez do botão para fundo escuro. */
  menu?: boolean;
}) {
  const router = useRouter();

  async function handleLogout() {
    await logout();
    clearSession();
    router.push('/login');
  }

  if (menu) {
    return (
      <button
        type="button"
        role="menuitem"
        onClick={handleLogout}
        className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md px-3 text-left text-body-md text-ink hover:bg-canvas-soft"
      >
        <LogoutIcon />
        Sair
      </button>
    );
  }

  if (compact) {
    return (
      <button
        onClick={handleLogout}
        title="Sair"
        aria-label="Sair"
        className="flex h-9 w-full items-center justify-center rounded-lg border border-on-primary/15 bg-on-primary/5 text-on-primary/80 transition-all hover:bg-on-primary/10 hover:text-on-primary"
      >
        <LogoutIcon />
      </button>
    );
  }

  return (
    <button
      onClick={handleLogout}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-on-primary/15 bg-on-primary/5 px-4 py-2 text-sm font-medium text-on-primary/80 transition-all hover:bg-on-primary/10 hover:text-on-primary"
    >
      <LogoutIcon />
      Sair
    </button>
  );
}

function LogoutIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </svg>
  );
}
