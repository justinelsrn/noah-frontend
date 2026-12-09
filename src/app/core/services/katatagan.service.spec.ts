import { HttpClient, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { Subject } from 'rxjs';

import { KatataganStorageService } from './katatagan-storage.service';
import {
  KatataganEntry,
  KatataganMessage,
  KatataganPlaceChange,
  KatataganService,
  samePlace,
} from './katatagan.service';

describe('KatataganService', () => {
  let service: KatataganService;
  let httpMock: HttpTestingController;
  let entries: KatataganEntry[];
  let savedConversation: KatataganEntry[];
  let otherTab: Subject<KatataganEntry[]>;
  let storage: jasmine.SpyObj<KatataganStorageService>;
  const url = environment.katatagan.askUrl;

  const magsaysay = { lat: 14.6551, lng: 121.0687, label: 'Magsaysay Ave' };
  const agoncillo = { lat: 14.65704, lng: 121.07214, label: 'F. Agoncillo St' };
  const quirino = { lat: 14.6542, lng: 121.0646, label: 'Quirino Ave' };

  const kinds = () => entries.map((entry) => entry.kind);
  const lastEntry = <T extends KatataganEntry>() =>
    entries[entries.length - 1] as T;

  /** Asks a question and answers it, as the mock API would. */
  const askAndAnswer = (question: string, location = magsaysay) => {
    service.send(question, location);
    httpMock.expectOne(url).flush({ question, answer: 'A reply', sources: [] });
  };

  /** Starts the service, as a page load does, with this conversation saved. */
  const start = () => {
    service = TestBed.inject(KatataganService);
    httpMock = TestBed.inject(HttpTestingController);
    service.entries$.subscribe((e) => (entries = e));
  };

  beforeEach(() => {
    savedConversation = [];
    otherTab = new Subject();
    storage = jasmine.createSpyObj<KatataganStorageService>(
      'KatataganStorageService',
      ['load', 'save'],
      { changes$: otherTab.asObservable() }
    );
    storage.load.and.callFake(() => savedConversation);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KatataganStorageService, useValue: storage },
      ],
    });
  });

  beforeEach(() => start());

  afterEach(() => httpMock.verify());

  it('adds the question at once and fills in the reply later', () => {
    service.send(' Is it safe here? ', magsaysay);

    const message = lastEntry<KatataganMessage>();
    expect(entries.length).toBe(1);
    expect(message.question).toBe('Is it safe here?');
    expect(message.status).toBe('loading');
    expect(message.location).toEqual(magsaysay);
    expect(message.askedAt instanceof Date).toBeTrue();

    const req = httpMock.expectOne(url);
    expect(req.request.body).toEqual({
      question: 'Is it safe here?',
      location: magsaysay,
    });
    req.flush({ question: 'Is it safe here?', answer: 'A reply', sources: [] });

    expect(lastEntry<KatataganMessage>().status).toBe('done');
    expect(lastEntry<KatataganMessage>().answer.answer).toBe('A reply');
  });

  it('marks a question as failed when the service is down', () => {
    spyOn(console, 'error');
    service.send('Is it safe here?');

    httpMock.expectOne(url).flush('down', { status: 500, statusText: 'Error' });

    expect(lastEntry<KatataganMessage>().status).toBe('error');
  });

  it('tells the page about each new question, so it can show the answer', () => {
    const asked: KatataganMessage[] = [];
    service.asked$.subscribe((message) => asked.push(message));

    service.send('   ');
    askAndAnswer('Is it safe here?', agoncillo);

    expect(asked.length).toBe(1);
    expect(asked[0].question).toBe('Is it safe here?');
    expect(asked[0].location).toEqual(agoncillo);
  });

  it('ignores empty questions and can clear the conversation', () => {
    service.send('   ');
    expect(entries).toEqual([]);

    askAndAnswer('One?');
    service.changePlace(agoncillo);
    service.clear();

    expect(entries).toEqual([]);
  });

  it('only refreshes the panel when the place changes with no conversation', () => {
    service.changePlace(agoncillo);

    expect(entries).toEqual([]);
  });

  it('adds a divider after the conversation when the place changes', () => {
    askAndAnswer('Is my location prone to flooding?');

    service.changePlace(agoncillo);

    const change = lastEntry<KatataganPlaceChange>();
    expect(kinds()).toEqual(['message', 'place-change']);
    expect(change.from).toEqual(magsaysay);
    expect(change.place).toEqual(agoncillo);
    expect(change.changedAt instanceof Date).toBeTrue();
  });

  it('shares one divider between moves made before the next question', () => {
    askAndAnswer('Is my location prone to flooding?');

    service.changePlace(agoncillo);
    const firstMove = lastEntry<KatataganPlaceChange>();
    service.changePlace(quirino);

    const change = lastEntry<KatataganPlaceChange>();
    expect(kinds()).toEqual(['message', 'place-change']);
    expect(change.id).toBe(firstMove.id);
    expect(change.from).toEqual(magsaysay);
    expect(change.place).toEqual(quirino);
  });

  it('keeps the time of a move when only the place name changes', () => {
    askAndAnswer('Is my location prone to flooding?');
    service.changePlace({ lat: agoncillo.lat, lng: agoncillo.lng });
    const unnamed = lastEntry<KatataganPlaceChange>();

    service.changePlace(agoncillo);

    expect(kinds()).toEqual(['message', 'place-change']);
    expect(lastEntry<KatataganPlaceChange>().place.label).toBe(
      'F. Agoncillo St'
    );
    expect(lastEntry<KatataganPlaceChange>().changedAt).toBe(unnamed.changedAt);
  });

  it('removes the divider when the pin returns to the last question', () => {
    askAndAnswer('Is my location prone to flooding?');
    service.changePlace(agoncillo);

    service.changePlace(magsaysay);

    expect(kinds()).toEqual(['message']);
  });

  it('marks a move when a question is asked about another place', () => {
    askAndAnswer('Is my location prone to flooding?');

    askAndAnswer('What hazards affect this area?', agoncillo);

    expect(kinds()).toEqual(['message', 'place-change', 'message']);
    expect((entries[1] as KatataganPlaceChange).place).toEqual(agoncillo);
  });

  it('puts a question asked again after its divider, and flags it', () => {
    askAndAnswer('Is my location prone to flooding?');
    service.changePlace(agoncillo);

    service.send('Is my location prone to flooding?', agoncillo, {
      askedAgain: true,
    });
    httpMock.expectOne(url).flush({ question: '', answer: '', sources: [] });

    expect(kinds()).toEqual(['message', 'place-change', 'message']);
    expect(lastEntry<KatataganMessage>().askedAgain).toBeTrue();
    expect(lastEntry<KatataganMessage>().location).toEqual(agoncillo);
  });

  it('lets an answer still loading finish for the place it was asked about', () => {
    service.send('Is my location prone to flooding?', magsaysay);
    service.changePlace(agoncillo);

    httpMock
      .expectOne(url)
      .flush({ question: '', answer: 'A reply', sources: [] });

    const message = entries[0] as KatataganMessage;
    expect(kinds()).toEqual(['message', 'place-change']);
    expect(message.status).toBe('done');
    expect(message.location).toEqual(magsaysay);
  });

  it('compares points to within about 10 cm', () => {
    expect(samePlace(magsaysay, { lat: 14.6551, lng: 121.0687 })).toBeTrue();
    expect(samePlace(magsaysay, { lat: 14.65511, lng: 121.0687 })).toBeFalse();
    expect(samePlace(magsaysay, null)).toBeFalse();
  });

  describe('saved in the browser', () => {
    const savedMessage: KatataganMessage = {
      kind: 'message',
      id: 7,
      question: 'Is my location prone to flooding?',
      status: 'done',
      location: magsaysay,
      askedAt: new Date(2026, 10, 18, 10, 12),
      answer: { question: '', answer: 'A reply', sources: [] },
    };

    it('restores the saved conversation, and new ids continue after it', () => {
      savedConversation = [savedMessage];
      // A second service stands in for the next page load.
      const reloaded = new KatataganService(
        TestBed.inject(HttpClient),
        storage
      );
      let shown: KatataganEntry[];
      reloaded.entries$.subscribe((e) => (shown = e));

      expect(shown).toEqual([savedMessage]);

      reloaded.send('What hazards affect this area?', magsaysay);
      httpMock.expectOne(url).flush({ question: '', answer: '', sources: [] });

      expect(shown[1].id).toBe(8);
    });

    it('saves every change: questions, replies, moves and a new conversation', () => {
      askAndAnswer('Is my location prone to flooding?');
      service.changePlace(agoncillo);
      service.clear();

      const saves = storage.save.calls.allArgs().map(([list]) => list);
      expect(saves.map((list) => list.length)).toEqual([1, 1, 2, 0]);
      expect((saves[0][0] as KatataganMessage).status).toBe('loading');
      expect((saves[1][0] as KatataganMessage).status).toBe('done');
    });

    it('follows another tab without saving its changes back', () => {
      otherTab.next([savedMessage]);

      expect(entries).toEqual([savedMessage]);
      expect(storage.save).not.toHaveBeenCalled();

      askAndAnswer('What hazards affect this area?');
      expect(entries.map((entry) => entry.id)).toEqual([7, 8]);
    });

    it('drops a late reply when another tab started a new conversation', () => {
      service.send('Is my location prone to flooding?', magsaysay);
      storage.save.calls.reset();

      otherTab.next([]);
      httpMock.expectOne(url).flush({ question: '', answer: '', sources: [] });

      expect(entries).toEqual([]);
      expect(storage.save).not.toHaveBeenCalled();
    });
  });
});
