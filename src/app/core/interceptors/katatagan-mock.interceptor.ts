import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  KatataganAnswer,
  KatataganAskRequest,
} from '@core/services/katatagan.service';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';

/** Requests to URLs that start with this prefix never leave the browser. */
export const KATATAGAN_MOCK_API_PREFIX = '/mock-api/katatagan/';

const MOCK_DELAY_MS = 600;

/**
 * Stands in for the Katatagan API until the real service is ready.
 * It answers any request under `/mock-api/katatagan/` with a sample reply.
 * To use the real service, change `katatagan.askUrl` in the environment
 * files; this interceptor then lets those requests through untouched.
 */
@Injectable()
export class KatataganMockInterceptor implements HttpInterceptor {
  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    if (!req.url.startsWith(KATATAGAN_MOCK_API_PREFIX)) {
      return next.handle(req);
    }

    const { question } = (req.body || {}) as Partial<KatataganAskRequest>;
    const body: KatataganAnswer = {
      question: question || '',
      answer:
        '[Sample answer. Katatagan will answer this question here, using official sources.]',
      sources: [
        { title: '[Agency]: [report or hazard map title], [date]' },
        { title: '[Agency]: [report or advisory title], [date]' },
      ],
      isMock: true,
    };

    return of(new HttpResponse({ status: 200, body })).pipe(
      delay(MOCK_DELAY_MS)
    );
  }
}
