type LogLevel = 'info' | 'warn' | 'error';

type LogMeta = Record<string, unknown>;

/**
 * Logger estrutural mínimo, sem dependências externas. Cada chamada emite uma
 * única linha JSON em stdout/stderr no formato
 * `{ level, event, timestamp, ...meta }`, o que permite extrair facilmente
 * campos como nome, data, formato e link a partir dos logs (ex.: via `jq`).
 */
const emit = (level: LogLevel, event: string, meta: LogMeta = {}): void => {
  const entry = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...meta,
  };

  const line = JSON.stringify(entry);

  if (level === 'error') {
    console.error(line);
    return;
  }

  console.log(line);
};

export const logger = {
  info: (event: string, meta?: LogMeta): void => emit('info', event, meta),
  warn: (event: string, meta?: LogMeta): void => emit('warn', event, meta),
  error: (event: string, meta?: LogMeta): void => emit('error', event, meta),
};

export type Logger = typeof logger;
