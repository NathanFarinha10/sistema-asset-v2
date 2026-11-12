import 'dotenv/config';

const PORT = process.env.PORT;
const DATABASE_URL = process.env.DATABASE_URL;
const DATABASE_POOL_MAX = process.env.DATABASE_POOL_MAX;
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN;
const BCRYPT_SALT_ROUNDS = process.env.BCRYPT_SALT_ROUNDS;
const MAIL_USERNAME = process.env.MAIL_USERNAME;
const MAIL_PASSWORD = process.env.MAIL_PASSWORD;
const MAIL_HOST = process.env.MAIL_HOST;
const MAIL_PORT = process.env.MAIL_PORT;
const MAIL_FROM = process.env.MAIL_FROM;
const CORS_ORIGIN = process.env.CORS_ORIGIN;
const API_PUBLIC_URL = process.env.API_PUBLIC_URL;
const FRONTEND_URL = process.env.FRONTEND_URL;
const BLOB_STORAGE_SAS_TOKEN = process.env.BLOB_STORAGE_SAS_TOKEN;
const BLOB_STORAGE_SAS_URL = process.env.BLOB_STORAGE_SAS_URL;
const BLOB_STORAGE_CONTAINER_NAME = process.env.BLOB_STORAGE_CONTAINER_NAME;
const BLOB_STORAGE_ACCOUNT_NAME = process.env.BLOB_STORAGE_ACCOUNT_NAME;
const AZURE_TENANT_ID = process.env.AZURE_TENANT_ID;
const AZURE_CLIENT_ID = process.env.AZURE_CLIENT_ID;
const AZURE_CLIENT_SECRET = process.env.AZURE_CLIENT_SECRET;
const AUTH_DISABLED = process.env.AUTH_DISABLED;
const DEV_USER_ID = process.env.DEV_USER_ID;
const DEV_USER_EMAIL = process.env.DEV_USER_EMAIL;

/**
 * Modo de desenvolvimento herdado do HighSDK para explorar a API sem montar login (`AUTH_DISABLED=true`).
 * `authenticate` passa a injetar um usuário fixo de desenvolvimento e `authorize`
 * deixa de barrar — ou seja, TODA rota fica aberta a quem alcançar a porta.
 *
 * Por isso é proibido em produção: o processo se recusa a subir.
 */
const authDisabled = AUTH_DISABLED === 'true';

if (authDisabled && process.env.NODE_ENV === 'production') {
  throw new Error('[Config] AUTH_DISABLED=true é proibido com NODE_ENV=production');
}

if (!PORT) {
  throw new Error('[Config] Missing required env variable: PORT');
}

if (!DATABASE_URL) {
  throw new Error('[Config] Missing required env variable: DATABASE_URL');
}

/**
 * Teto de conexões do pool. Opcional: ausente mantém o padrão do driver, que é o
 * certo para um PostgreSQL de servidor. Existe para o banco embutido do HighSDK
 * (PGlite), que atende tudo numa sessão só — mais de uma conexão ali faz as
 * consultas se atropelarem ("unnamed prepared statement does not exist").
 */
const databasePoolMax = DATABASE_POOL_MAX ? Number(DATABASE_POOL_MAX) : undefined;

if (databasePoolMax !== undefined && (!Number.isInteger(databasePoolMax) || databasePoolMax <= 0)) {
  throw new Error('[Config] DATABASE_POOL_MAX must be a positive integer');
}

if (!JWT_SECRET) {
  throw new Error('[Config] Missing required env variable: JWT_SECRET');
}

if (!JWT_EXPIRES_IN) {
  throw new Error('[Config] Missing required env variable: JWT_EXPIRES_IN');
}

if (!BCRYPT_SALT_ROUNDS) {
  throw new Error('[Config] Missing required env variable: BCRYPT_SALT_ROUNDS');
}

const bcryptSaltRounds = Number(BCRYPT_SALT_ROUNDS);

if (!Number.isInteger(bcryptSaltRounds) || bcryptSaltRounds <= 0) {
  throw new Error('[Config] BCRYPT_SALT_ROUNDS must be a positive integer');
}

if (!MAIL_USERNAME) {
  throw new Error('[Config] Missing required env variable: MAIL_USERNAME');
}

if (!MAIL_PASSWORD) {
  throw new Error('[Config] Missing required env variable: MAIL_PASSWORD');
}

const mailHost = MAIL_HOST ?? 'smtp.office365.com';
const mailPort = MAIL_PORT ? Number(MAIL_PORT) : 587;

if (!Number.isInteger(mailPort) || mailPort <= 0) {
  throw new Error('[Config] MAIL_PORT must be a positive integer');
}

const mailFrom = MAIL_FROM ?? MAIL_USERNAME;

if (!BLOB_STORAGE_SAS_TOKEN) {
  throw new Error('[Config] Missing required env variable: BLOB_STORAGE_SAS_TOKEN');
}

if (!BLOB_STORAGE_SAS_URL) {
  throw new Error('[Config] Missing required env variable: BLOB_STORAGE_SAS_URL');
}

if (!BLOB_STORAGE_CONTAINER_NAME) {
  throw new Error('[Config] Missing required env variable: BLOB_STORAGE_CONTAINER_NAME');
}

if (!BLOB_STORAGE_ACCOUNT_NAME) {
  throw new Error('[Config] Missing required env variable: BLOB_STORAGE_ACCOUNT_NAME');
}

if (!AZURE_TENANT_ID) {
  throw new Error('[Config] Missing required env variable: AZURE_TENANT_ID');
}

if (!AZURE_CLIENT_ID) {
  throw new Error('[Config] Missing required env variable: AZURE_CLIENT_ID');
}

if (!AZURE_CLIENT_SECRET) {
  throw new Error('[Config] Missing required env variable: AZURE_CLIENT_SECRET');
}

if (!API_PUBLIC_URL) {
  throw new Error('[Config] Missing required env variable: API_PUBLIC_URL');
}

const apiPublicUrl = API_PUBLIC_URL.replace(/\/+$/, '');

if (!FRONTEND_URL) {
  throw new Error('[Config] Missing required env variable: FRONTEND_URL');
}

const frontendUrl = FRONTEND_URL.replace(/\/+$/, '');

/**
 * Onde fica o arquivo bruto da ingestão (ADR 0007): `azure` (o container do Blob Storage)
 * ou `local` (uma pasta, só no desenvolvimento). Em produção é sempre `azure`.
 */
const RAW_FILES_STORAGE = process.env.RAW_FILES_STORAGE ?? 'local';
if (RAW_FILES_STORAGE !== 'local' && RAW_FILES_STORAGE !== 'azure') {
  throw new Error('[Config] RAW_FILES_STORAGE must be "local" or "azure"');
}
if (RAW_FILES_STORAGE === 'local' && process.env.NODE_ENV === 'production') {
  throw new Error('[Config] RAW_FILES_STORAGE=local é proibido com NODE_ENV=production');
}
const rawFilesStorage: 'local' | 'azure' = RAW_FILES_STORAGE;
const rawFilesDir = process.env.RAW_FILES_DIR ?? '.raw-files';

const corsOrigins = CORS_ORIGIN
  ? CORS_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
  : undefined;

export const env = {
  authDisabled,
  // Identidade usada quando `authDisabled` está ligado. Aponte `DEV_USER_ID` para
  // um usuário que exista no banco se for gravar registros que guardam o autor.
  devUserId: DEV_USER_ID ?? 'a1b2c3d4-0000-4000-8000-000000000001',
  devUserEmail: DEV_USER_EMAIL ?? 'dev@highpar.local',
  // O segundo usuário fixo de desenvolvimento: existe para testar o segundo olho (quem pede
  // não aprova) num ambiente que só tem uma pessoa. Só vale com uthDisabled.
  devSecondUserId: 'a1b2c3d4-0000-4000-8000-000000000002',
  devSecondUserEmail: 'dev2@highpar.local',
  port: Number(PORT),
  databaseUrl: DATABASE_URL,
  databasePoolMax,
  jwtSecret: JWT_SECRET,
  jwtExpiresIn: JWT_EXPIRES_IN,
  bcryptSaltRounds,
  mailUsername: MAIL_USERNAME,
  mailPassword: MAIL_PASSWORD,
  mailHost,
  mailPort,
  mailFrom,
  mailSecure: mailPort === 465,
  corsOrigins,
  blobStorageSasToken: BLOB_STORAGE_SAS_TOKEN,
  blobStorageSasUrl: BLOB_STORAGE_SAS_URL,
  blobStorageContainerName: BLOB_STORAGE_CONTAINER_NAME,
  blobStorageAccountName: BLOB_STORAGE_ACCOUNT_NAME,
  azureTenantId: AZURE_TENANT_ID,
  azureClientId: AZURE_CLIENT_ID,
  azureClientSecret: AZURE_CLIENT_SECRET,
  apiPublicUrl,
  frontendUrl,
  rawFilesStorage,
  rawFilesDir,
};
