import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';

/**
 * Error handling: every error leaves the service in ONE shape
 *   { success: false, statusCode, error, message, path, timestamp }
 * `message` stays compatible with Nest's default (string or string[]), so existing frontend code keeps working.
 * Unexpected errors (bugs, DB down) are logged with their stack and answered as 500 without leaking internals.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') throw exception; // WebSocket errors are handled by the gateway itself
    const ctx = host.switchToHttp();
    const req = ctx.getRequest();
    const res = ctx.getResponse();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as any;
      message = typeof body === 'string' ? body : body?.message ?? exception.message;
      error = (typeof body === 'object' && body?.error) || exception.name.replace(/Exception$/, '');
    } else if ((exception as any)?.name === 'MongoServerSelectionError' || (exception as any)?.name === 'MongoNetworkError') {
      status = HttpStatus.SERVICE_UNAVAILABLE;
      message = 'Database is unavailable, try again later';
      error = 'Service Unavailable';
    }

    if (status >= 500) this.logger.error(`${req.method} ${req.url} -> ${status}`, (exception as Error)?.stack);
    res.status(status).json({ success: false, statusCode: status, error, message, path: req.url, timestamp: new Date().toISOString() });
  }
}
