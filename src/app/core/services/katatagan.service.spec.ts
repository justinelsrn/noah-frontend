import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { KatataganMessage, KatataganService } from './katatagan.service';

describe('KatataganService', () => {
  let service: KatataganService;
  let httpMock: HttpTestingController;
  let messages: KatataganMessage[];
  const url = environment.katatagan.askUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(KatataganService);
    httpMock = TestBed.inject(HttpTestingController);
    service.messages$.subscribe((m) => (messages = m));
  });

  afterEach(() => httpMock.verify());

  it('adds the question at once and fills in the reply later', () => {
    const location = { lat: 14.65, lng: 121.07, label: 'Magsaysay Ave' };
    service.send(' Is it safe here? ', location);

    expect(messages.length).toBe(1);
    expect(messages[0].question).toBe('Is it safe here?');
    expect(messages[0].status).toBe('loading');

    const req = httpMock.expectOne(url);
    expect(req.request.body).toEqual({
      question: 'Is it safe here?',
      location,
    });
    req.flush({ question: 'Is it safe here?', answer: 'A reply', sources: [] });

    expect(messages[0].status).toBe('done');
    expect(messages[0].answer.answer).toBe('A reply');
  });

  it('marks a question as failed when the service is down', () => {
    spyOn(console, 'error');
    service.send('Is it safe here?');

    httpMock.expectOne(url).flush('down', { status: 500, statusText: 'Error' });

    expect(messages[0].status).toBe('error');
  });

  it('ignores empty questions and can clear the conversation', () => {
    service.send('   ');
    expect(messages).toEqual([]);

    service.send('One?');
    httpMock.expectOne(url).flush({ question: '', answer: '', sources: [] });
    service.clear();

    expect(messages).toEqual([]);
  });
});
