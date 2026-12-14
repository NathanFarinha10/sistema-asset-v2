import { fileURLToPath } from 'node:url';

import type { StorybookConfig } from '@storybook/react-vite';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  staticDirs: ['../public'],
  addons: [],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  // Os componentes vêm de `frontend/`, e o que eles puxam (as fontes do KaTeX, por exemplo) mora
  // em `frontend/node_modules`: o servidor precisa poder servir arquivos de fora desta pasta.
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    server: {
      ...viteConfig.server,
      fs: { ...viteConfig.server?.fs, allow: [...(viteConfig.server?.fs?.allow ?? []), repositoryRoot] },
    },
  }),
};

export default config;
