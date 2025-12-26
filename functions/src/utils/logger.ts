/**
 * Structured logging utility
 * Logs include tenantId and userId for audit trail
 */

export interface LogContext {
  tenantId?: string;
  userId?: string;
  requestId?: string;
  [key: string]: unknown;
}

export class Logger {
  private context: LogContext;

  constructor(context: LogContext = {}) {
    this.context = context;
  }

  private formatMessage(level: string, message: string, extra?: Record<string, unknown>): string {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...this.context,
      ...extra,
    };
    return JSON.stringify(logEntry);
  }

  info(message: string, extra?: Record<string, unknown>): void {
    console.log(this.formatMessage('INFO', message, extra));
  }

  warn(message: string, extra?: Record<string, unknown>): void {
    console.warn(this.formatMessage('WARN', message, extra));
  }

  error(message: string, error: Error | string, extra?: Record<string, unknown>): void {
    const errorDetails = error instanceof Error 
      ? { error: error.message, stack: error.stack }
      : { error };
    console.error(this.formatMessage('ERROR', message, { ...errorDetails, ...extra }));
  }

  debug(message: string, extra?: Record<string, unknown>): void {
    if (process.env.DEBUG === 'true') {
      console.debug(this.formatMessage('DEBUG', message, extra));
    }
  }
}

