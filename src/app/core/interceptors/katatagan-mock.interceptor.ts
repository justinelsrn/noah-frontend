import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  chatUrl,
  KatataganChatRequest,
  KatataganChatResponse,
} from '@core/services/katatagan.service';
import { environment } from '@env/environment';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';

const MOCK_DELAY_MS = 600;

/**
 * Stands in for the Katatagan API when `environment.katatagan.useMock` is
 * true. It answers `POST {apiUrl}/chat` in the browser with a sample reply
 * in the API's shape. With the flag off it lets every request through.
 */
@Injectable()
export class KatataganMockInterceptor implements HttpInterceptor {
  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    if (
      !environment.katatagan.useMock ||
      req.method !== 'POST' ||
      req.url !== chatUrl()
    ) {
      return next.handle(req);
    }

    const { location } = (req.body || {}) as Partial<KatataganChatRequest>;
    const body: KatataganChatResponse = {
      mode: 'generated',
      language: 'en',
      location: {
        psgc: location || '',
        name: '[Place name]',
        level: 'barangay',
      },
      answer_scope: {
        psgc: location || '',
        name: '[Place name]',
        level: 'barangay',
      },
      answer:
        '[Sample answer. Katatagan will answer this question here, using official sources.] [1][2]',
      sources: [
        { id: 1, title: '[Document title]', page: 1, year: '[year]' },
        { id: 2, title: '[Document title]', page: 2, year: '[year]' },
      ],
      llm_note: null,
      api_version: '1.0',
      isMock: true,
    };

    return of(new HttpResponse({ status: 200, body })).pipe(
      delay(MOCK_DELAY_MS)
    );
  }
}
