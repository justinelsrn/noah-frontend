import {
  HTTP_INTERCEPTORS,
  HttpClient,
  provideHttpClient,
  withInterceptorsFromDi,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import {
  chatUrl,
  KatataganChatResponse,
} from '@core/services/katatagan.service';
import { environment } from '@env/environment';

import { KatataganMockInterceptor } from './katatagan-mock.interceptor';

describe('KatataganMockInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  const originalUseMock = environment.katatagan.useMock;
  const body = {
    question: 'What hazards affect this area?',
    location: '1380900010',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        {
          provide: HTTP_INTERCEPTORS,
          useClass: KatataganMockInterceptor,
          multi: true,
        },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.katatagan.useMock = originalUseMock;
    httpMock.verify();
  });

  it('answers the chat API with a sample reply when the mock is on', fakeAsync(() => {
    environment.katatagan.useMock = true;
    let reply: KatataganChatResponse;

    http
      .post<KatataganChatResponse>(chatUrl(), body)
      .subscribe((r) => (reply = r));
    tick(1000);

    expect(reply.isMock).toBeTrue();
    expect(reply.mode).toBe('generated');
    expect(reply.location.psgc).toBe('1380900010');
    expect(reply.sources.length).toBe(2);
    httpMock.expectNone(() => true);
  }));

  it('lets the chat request through to the API when the mock is off', () => {
    environment.katatagan.useMock = false;

    http.post(chatUrl(), body).subscribe();

    const req = httpMock.expectOne(chatUrl());
    expect(req.request.body).toEqual(body);
    req.flush({ mode: 'refusal', answer: '', sources: [] });
  });

  it('lets other requests through even when the mock is on', () => {
    environment.katatagan.useMock = true;

    http.get('https://example.org/other').subscribe();

    httpMock.expectOne('https://example.org/other').flush({});
  });
});
