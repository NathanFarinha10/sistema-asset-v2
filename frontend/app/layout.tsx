import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { THEME_INIT_SCRIPT } from '@/modules/management/account';

import './globals.css';

export const metadata: Metadata = {
  title: 'Highpar Investimentos',
  description: 'Plataforma de investimentos da Highpar: o registro de investimentos da gestora.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
