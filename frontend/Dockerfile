# Imagem simples do portal da plataforma de investimentos Highpar (Next.js 16).
FROM node:22-alpine

WORKDIR /app

# Instala dependências a partir do lockfile (cache eficiente).
COPY package.json package-lock.json ./
RUN npm ci

# Código-fonte.
COPY . .

# URL da API embutida no build (NEXT_PUBLIC_* é inlined). Sobrescreva com
# --build-arg NEXT_PUBLIC_API_URL=... se necessário.
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Liga o módulo Financeiro. Como NEXT_PUBLIC_* é inlined no build, precisa entrar
# aqui (não basta a env do servidor). Default 'false' — só o build que passar
# --build-arg NEXT_PUBLIC_ENABLE_FINANCIAL=true exibe o módulo. O acesso ao banco
# (FINANCIAL_DATABASE_URL) continua sendo env de RUNTIME, no servidor.
ARG NEXT_PUBLIC_ENABLE_FINANCIAL=false
ENV NEXT_PUBLIC_ENABLE_FINANCIAL=$NEXT_PUBLIC_ENABLE_FINANCIAL

RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000

CMD ["npm", "run", "start"]
