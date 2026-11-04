'use client';

import { useEffect } from 'react';

import { setUnauthorizedHandler } from '@/shared/lib/api';

import { getMe } from '../services/auth.service';
import { clearSession } from '../utils/session';

// Vigia a sessão dentro do hub: registra o handler de 401 (logout automático) e,
// ao entrar, valida a sessão no backend. Se o cookie httpOnly tiver expirado,
// limpa a sessão-ponte e volta ao login. Não renderiza nada.
export function SessionGuard() {
  useEffect(() => {
    let active = true;

    function handleUnauthorized() {
      if (!active) return;
      active = false;
      clearSession();
      window.location.replace('/login');
    }

    setUnauthorizedHandler(handleUnauthorized);
    // Validação proativa: um 401 aqui dispara o handler acima via apiFetch.
    void getMe().catch(() => {});

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  return null;
}
