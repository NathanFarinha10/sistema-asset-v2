import type { Decorator, Preview } from '@storybook/react-vite';
import { useEffect } from 'react';

import '../src/preview.css';

// Aplica o tema escolhido na barra do Storybook ao <html>, como o portal faz.
const withTheme: Decorator = (Story, context) => {
  const theme = context.globals.theme === 'escuro' ? 'dark' : 'light';
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return <Story />;
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: 'Tema',
      toolbar: {
        title: 'Tema',
        icon: 'mirror',
        items: [
          { value: 'claro', title: 'Claro' },
          { value: 'escuro', title: 'Escuro' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: 'claro' },
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    options: {
      storySort: {
        order: ['Fundamentos', 'Componentes', ['Ações', 'Formulário', 'Dados', 'Estados', 'Casca']],
      },
    },
  },
};

export default preview;
