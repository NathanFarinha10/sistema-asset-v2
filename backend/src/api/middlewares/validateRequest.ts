import type { Request, RequestHandler } from 'express';
import type { ZodIssue, ZodType } from 'zod';

import { AppError } from '@shared/errors';

type RequestSegment = 'body' | 'params' | 'query' | 'headers';

type RequestValidationSchemas = Partial<Record<RequestSegment, ZodType>>;

type RequestValidationIssue = {
  segmento: RequestSegment;
  campo: string;
  codigo: string;
  mensagem: string;
};

const requestSegments: RequestSegment[] = ['params', 'query', 'body', 'headers'];

const getRequestSegmentValue = (req: Request, segment: RequestSegment): unknown => {
  return req[segment];
};

const setValidatedRequestSegment = (req: Request, segment: RequestSegment, value: unknown) => {
  const mutableReq = req as Request & {
    body: unknown;
    params: Request['params'];
    query: Request['query'];
  };

  if (segment === 'body') {
    mutableReq.body = value;
  }

  if (segment === 'params') {
    mutableReq.params = value as Request['params'];
  }

  if (segment === 'query') {
    Object.defineProperty(mutableReq, 'query', {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
};

const formatIssuePath = (issue: ZodIssue) => {
  if (issue.path.length === 0) {
    return 'root';
  }

  return issue.path.map(String).join('.');
};

export const validateRequest = (schemas: RequestValidationSchemas): RequestHandler => {
  return (req, _res, next) => {
    const issues: RequestValidationIssue[] = [];

    for (const segment of requestSegments) {
      const schema = schemas[segment];

      if (schema === undefined) {
        continue;
      }

      const result = schema.safeParse(getRequestSegmentValue(req, segment));

      if (!result.success) {
        issues.push(
          ...result.error.issues.map((issue) => ({
            segmento: segment,
            campo: formatIssuePath(issue),
            codigo: issue.code,
            mensagem: issue.message,
          })),
        );

        continue;
      }

      setValidatedRequestSegment(req, segment, result.data);
    }

    if (issues.length > 0) {
      next(
        new AppError('Dados da requisição inválidos', 400, {
          code: 'REQUEST_VALIDATION_ERROR',
          details: issues,
        }),
      );

      return;
    }

    next();
  };
};
