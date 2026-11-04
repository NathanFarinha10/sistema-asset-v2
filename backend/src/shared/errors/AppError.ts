export type AppErrorDetails = Record<string, unknown> | unknown[];

type AppErrorOptions = {
  code?: string;
  details?: AppErrorDetails;
};

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: AppErrorDetails;
  public readonly isOperational = true;

  constructor(message: string, statusCode = 400, options: AppErrorOptions = {}) {
    super(message);

    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = options.code ?? 'APP_ERROR';
    this.details = options.details;

    Error.captureStackTrace(this, this.constructor);
  }
}
