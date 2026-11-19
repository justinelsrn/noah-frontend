import {
  HTTP_INTERCEPTORS,
  provideHttpClient,
  withInterceptorsFromDi,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import {
  KatataganAnswer,
  KatataganService,
} from '@core/services/katatagan.service';
import { environment } from '@env/environment';

import {
  KATATAGAN_MOCK_API_PREFIX,
  KatataganMockInterceptor,
} from './katatagan-mock.interceptor';

describe('KatataganMockInterceptor', () => {
  let service: KatataganService;
  let httpMock: HttpTestingController;
  const originalUrl = environment.katatagan.askUrl;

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
    service = TestBed.inject(KatataganService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.katatagan.askUrl = originalUrl;
    httpMock.verify();
  });

  it('answers the mock URL with a sample reply, without a network call', fakeAsync(() => {
    environment.katatagan.askUrl = `${KATATAGAN_MOCK_API_PREFIX}ask`;
    let answer: KatataganAnswer;

    service.ask('What hazards affect this area?').subscribe((a) => {
      answer = a;
    });
    tick(1000);

    expect(answer.question).toBe('What hazards affect this area?');
    expect(answer.isMock).toBeTrue();
    httpMock.expectNone(() => true);
  }));

  it('lets requests to a real URL through', () => {
    environment.katatagan.askUrl = 'https://example.org/ask';

    service.ask('What hazards affect this area?').subscribe();

    const req = httpMock.expectOne('https://example.org/ask');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      question: 'What hazards affect this area?',
      location: null,
    });
    req.flush({ question: '', answer: '', sources: [] });
  });
});
