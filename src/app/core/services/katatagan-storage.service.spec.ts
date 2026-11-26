import { TestBed } from '@angular/core/testing';

import {
  KATATAGAN_CONVERSATION_MAX_ENTRIES,
  KATATAGAN_CONVERSATION_STORAGE_KEY,
  KATATAGAN_CONVERSATION_TTL_MS,
  KatataganStorageService,
} from './katatagan-storage.service';
import {
  KatataganEntry,
  KatataganMessage,
  KatataganPlaceChange,
} from './katatagan.service';

describe('KatataganStorageService', () => {
  let service: KatataganStorageService;
  const key = KATATAGAN_CONVERSATION_STORAGE_KEY;

  const magsaysay = { lat: 14.6551, lng: 121.0687, label: 'Magsaysay Ave' };
  const agoncillo = { lat: 14.65704, lng: 121.07214, label: 'F. Agoncillo St' };

  const message = (
    id: number,
    changes: Partial<KatataganMessage> = {}
  ): KatataganMessage => ({
    kind: 'message',
    id,
    question: `Question ${id}?`,
    status: 'done',
    location: magsaysay,
    askedAt: new Date(2026, 10, 18, 10, 12),
    answer: {
      question: `Question ${id}?`,
      answer: 'A reply',
      sources: [{ title: 'A source' }],
      isMock: true,
    },
    ...changes,
  });
  const placeChange = (id: number): KatataganPlaceChange => ({
    kind: 'place-change',
    id,
    from: magsaysay,
    place: agoncillo,
    changedAt: new Date(2026, 10, 18, 10, 16),
  });

  const saved = () => JSON.parse(localStorage.getItem(key));
  const store = (value: unknown) =>
    localStorage.setItem(key, JSON.stringify(value));

  beforeEach(() => {
    localStorage.removeItem(key);
    TestBed.configureTestingModule({});
    service = TestBed.inject(KatataganStorageService);
  });

  afterEach(() => localStorage.removeItem(key));

  it('saves a conversation and restores it as it was', () => {
    const conversation: KatataganEntry[] = [
      message(1),
      placeChange(2),
      message(3, { location: agoncillo, askedAgain: true }),
    ];

    service.save(conversation);

    expect(saved().entries[0].askedAt).toBe(
      new Date(2026, 10, 18, 10, 12).getTime()
    );
    expect(service.load()).toEqual(conversation);
  });

  it('shows a reply that was still loading when the page closed as failed', () => {
    service.save([message(1, { status: 'loading', answer: undefined })]);

    expect((service.load()[0] as KatataganMessage).status).toBe('error');
  });

  it('deletes the saved copy when the conversation is empty', () => {
    service.save([message(1)]);

    service.save([]);

    expect(localStorage.getItem(key)).toBeNull();
    expect(service.load()).toEqual([]);
  });

  it('forgets a conversation 7 days after its last change', () => {
    service.save([message(1)]);
    store({
      ...saved(),
      savedAt: Date.now() - KATATAGAN_CONVERSATION_TTL_MS - 1000,
    });

    expect(service.load()).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('drops malformed data and keeps the entries that are whole', () => {
    localStorage.setItem(key, '{not json');
    expect(service.load()).toEqual([]);

    store({ savedAt: Date.now(), entries: 'not a list' });
    expect(service.load()).toEqual([]);

    service.save([message(1), message(2)]);
    const value = saved();
    value.entries[1].status = 'thinking';
    value.entries.push({ kind: 'message', id: 9, question: 42 });
    store(value);

    expect(service.load().map((entry) => entry.id)).toEqual([1]);
  });

  it('keeps only the newest entries, starting with a question', () => {
    const conversation: KatataganEntry[] = [];
    for (let id = 1; id <= KATATAGAN_CONVERSATION_MAX_ENTRIES + 1; id++) {
      conversation.push(id % 2 ? message(id) : placeChange(id));
    }

    service.save(conversation);

    const restored = service.load();
    // The oldest question goes, and so does the divider that followed it.
    expect(restored.length).toBe(KATATAGAN_CONVERSATION_MAX_ENTRIES - 1);
    expect(restored[0].kind).toBe('message');
    expect(restored[0].id).toBe(3);
  });

  it('keeps working when the browser blocks storage', () => {
    spyOn(Storage.prototype, 'setItem').and.throwError('QuotaExceededError');
    spyOn(Storage.prototype, 'getItem').and.throwError('SecurityError');

    expect(() => service.save([message(1)])).not.toThrow();
    expect(service.load()).toEqual([]);
  });

  it('passes on changes made in another tab, with replies still loading', () => {
    const changes: KatataganEntry[][] = [];
    const subscription = service.changes$.subscribe((entries) =>
      changes.push(entries)
    );
    service.save([message(1, { status: 'loading', answer: undefined })]);

    window.dispatchEvent(new StorageEvent('storage', { key }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'other.key' }));
    subscription.unsubscribe();
    window.dispatchEvent(new StorageEvent('storage', { key }));

    expect(changes.length).toBe(1);
    expect((changes[0][0] as KatataganMessage).status).toBe('loading');
  });
});
