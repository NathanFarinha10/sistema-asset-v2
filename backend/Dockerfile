FROM node:22-bookworm-slim AS deps

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM deps AS build

COPY tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src

RUN npm run build

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# `tsconfig.json` + `src` são necessários para o `prisma db seed` do deploy: o seed
# é TypeScript (`tsx prisma/seed.ts`, ver prisma.config.ts) e importa de `src/shared`
# (o singleton do Prisma e as constantes de referência), inclusive pelo alias
# `@shared/*` que o tsx resolve pelo tsconfig. Sem isso o seed quebra em runtime
# com MODULE_NOT_FOUND. O app em si continua rodando pelo `dist` compilado.
COPY tsconfig.json ./
COPY src ./src
RUN npm ci --omit=dev --ignore-scripts \
  && npm run prisma:generate \
  && npm cache clean --force

COPY --from=build /app/dist ./dist

EXPOSE 3000

CMD ["npm", "start"]
