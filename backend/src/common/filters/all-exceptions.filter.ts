import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/** Единый конверт ошибки (specs/02-api.md). */
export type ErrorEnvelope = {
  error: string;
  message: string;
  details?: Record<string, unknown>;
  idempotencyKey?: string;
  timestamp: string;
};

const MACHINE_CODE_RE = /^[a-z][a-z0-9_]*$/;

const STATUS_FALLBACK: Record<number, string> = {
  400: 'validation_failed',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'conflict',
  422: 'validation_failed',
  500: 'internal_error',
};

/**
 * Приводит все ответы об ошибках к единому формату:
 * { error, message, details?, idempotencyKey?, timestamp }.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status: number;
    let envelope: ErrorEnvelope;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      envelope = this.fromHttpException(exception, status);
    } else {
      status = HttpStatus.INTERNAL_SERVER_ERROR;
      envelope = {
        error: 'internal_error',
        message: 'Внутренняя ошибка сервера',
        timestamp: new Date().toISOString(),
      };
      const error = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`Unhandled exception: ${error.message}`, error.stack);
    }

    const idempotencyKey = this.readIdempotencyKey(request);
    if (idempotencyKey !== undefined) {
      envelope.idempotencyKey = idempotencyKey;
    }

    response.status(status).json(envelope);
  }

  private fromHttpException(exception: HttpException, status: number): ErrorEnvelope {
    const timestamp = new Date().toISOString();
    const response = exception.getResponse();

    if (typeof response === 'string') {
      return { error: STATUS_FALLBACK[status] ?? 'error', message: response, timestamp };
    }

    const body = response as { error?: unknown; message?: unknown; details?: unknown };
    const code =
      typeof body.error === 'string' && MACHINE_CODE_RE.test(body.error)
        ? body.error
        : (STATUS_FALLBACK[status] ?? 'error');
    const message = this.normalizeMessage(body.message) ?? exception.message;

    const envelope: ErrorEnvelope = { error: code, message, timestamp };
    if (body.details !== undefined && typeof body.details === 'object' && body.details !== null) {
      envelope.details = body.details as Record<string, unknown>;
    }
    return envelope;
  }

  private normalizeMessage(message: unknown): string | undefined {
    if (typeof message === 'string') {
      return message;
    }
    if (Array.isArray(message)) {
      const first = message[0];
      return typeof first === 'string' ? first : undefined;
    }
    return undefined;
  }

  private readIdempotencyKey(request: Request): string | undefined {
    const value = request.headers['idempotency-key'];
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
    return undefined;
  }
}
