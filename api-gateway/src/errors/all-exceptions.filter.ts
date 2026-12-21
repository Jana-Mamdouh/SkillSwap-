import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { sendError } from './error-body';

/** Everything thrown inside the gateway (401 of the auth middleware, unknown route, a bug) leaves in the common error shape. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('GatewayError');

  catch(exception: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest();
    const res = host.switchToHttp().getResponse();
    if (exception instanceof HttpException) {
      const body = exception.getResponse() as any;
      return sendError(req, res, exception.getStatus(), typeof body === 'string' ? body : body.message ?? exception.message);
    }
    this.logger.error(`[${req.requestId}] ${req.method} ${String(req.originalUrl).split('?')[0]}`, exception instanceof Error ? exception.stack : String(exception));
    sendError(req, res, 500, 'Internal server error'); // never leak internal details
  }
}
