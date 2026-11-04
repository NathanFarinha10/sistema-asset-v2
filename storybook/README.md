# Storybook — vitrine dos componentes da plataforma

Mostra os componentes **reais** de `frontend/shared/components/ui`, com os tokens do
`frontend/app/globals.css`, nos temas claro e escuro (ADR 0010, adendo). Nada aqui é cópia:
mudar um componente no frontend muda a vitrine.

Regra do repositório: **componente nasce aqui** antes de entrar numa tela.

```bash
npm install
npm run storybook        # http://localhost:6006
```

As histórias ficam em `src/stories/`. `next/link` e `next/navigation` são trocados por versões
de vitrine em `src/next-shims/`. O frontend precisa estar com as dependências instaladas
(`cd ../frontend && npm install`).