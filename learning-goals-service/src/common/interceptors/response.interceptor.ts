import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { isObservable, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';

/**
 * Interceptor: wraps every successful response as { success, data } and logs the request duration.
 * A stream (Observable, used by the SSE endpoint) is passed through untouched.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const started = Date.now();
    return next.handle().pipe(
      tap(() => this.logger.log(`${req.method} ${req.url} - ${Date.now() - started}ms`)),
      map((data) => (isObservable(data) ? data : { success: true, data })),
    );
  }
}
