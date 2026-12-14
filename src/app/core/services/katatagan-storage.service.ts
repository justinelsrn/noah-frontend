import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type {
  KatataganAnswer,
  KatataganEntry,
  KatataganMessage,
  KatataganPlace,
  KatataganPlaceChange,
} from './katatagan.service';

export const KATATAGAN_CONVERSATION_STORAGE_KEY =
  'noah.katatagan.conversation.v1';
/** The saved copy keeps only the newest entries, to stay well under the quota. */
export const KATATAGAN_CONVERSATION_MAX_ENTRIES = 100;
/** Seven days without a change, which is as long as Safari keeps it anyway. */
export const KATATAGAN_CONVERSATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** An entry as saved: dates become milliseconds since 1970. */
type StoredMessage = Omit<KatataganMessage, 'askedAt'> & { askedAt: number };
type StoredPlaceChange = Omit<KatataganPlaceChange, 'changedAt'> & {
  changedAt: number;
};
type StoredEntry = StoredMessage | StoredPlaceChange;

type StoredConversation = {
  savedAt: number;
  entries: StoredEntry[];
};

/**
 * Keeps the Katatagan conversation in localStorage, so it survives closing
 * the tab and the browser. Every read and write may fail (storage blocked,
 * full or cleared), and then the conversation simply lives in memory.
 */
@Injectable({
  providedIn: 'root',
})
export class KatataganStorageService {
  /** The conversation each time another tab of the site saves it. */
  readonly changes$: Observable<KatataganEntry[]> = new Observable(
    (subscriber) => {
      const onStorage = (event: StorageEvent) => {
        // `key` is null when another tab clears all of the site's storage.
        if (
          event.key === KATATAGAN_CONVERSATION_STORAGE_KEY ||
          event.key === null
        ) {
          subscriber.next(this.read(false));
        }
      };
      window.addEventListener('storage', onStorage);
      return () => window.removeEventListener('storage', onStorage);
    }
  );

  /**
   * The saved conversation, ready to show again. A reply still loading when
   * the page closed will never arrive, so it shows as failed.
   */
  load(): KatataganEntry[] {
    return this.read(true);
  }

  /** Saves the conversation, or deletes the saved copy when it is empty. */
  save(entries: KatataganEntry[]): void {
    try {
      const kept = trim(entries);
      if (!kept.length) {
        localStorage.removeItem(KATATAGAN_CONVERSATION_STORAGE_KEY);
        return;
      }

      const stored: StoredConversation = {
        savedAt: Date.now(),
        entries: kept.map(toStored),
      };
      localStorage.setItem(
        KATATAGAN_CONVERSATION_STORAGE_KEY,
        JSON.stringify(stored)
      );
    } catch {
      // The conversation keeps working in memory when storage is blocked or full.
    }
  }

  private read(restoring: boolean): KatataganEntry[] {
    try {
      const saved = localStorage.getItem(KATATAGAN_CONVERSATION_STORAGE_KEY);
      if (!saved) {
        return [];
      }

      const stored: unknown = JSON.parse(saved);
      const age = isStoredConversation(stored)
        ? Date.now() - stored.savedAt
        : Infinity;
      if (!(age <= KATATAGAN_CONVERSATION_TTL_MS)) {
        localStorage.removeItem(KATATAGAN_CONVERSATION_STORAGE_KEY);
        return [];
      }

      const entries = trim(
        (stored as StoredConversation).entries
          .filter(isStoredEntry)
          .map(fromStored)
      );
      return restoring ? entries.map(interrupt) : entries;
    } catch {
      return [];
    }
  }
}

/** The newest entries, starting with a question: a divider needs one before it. */
function trim(entries: KatataganEntry[]): KatataganEntry[] {
  const newest = entries.slice(-KATATAGAN_CONVERSATION_MAX_ENTRIES);
  const firstQuestion = newest.findIndex((entry) => entry.kind === 'message');
  return firstQuestion === -1 ? [] : newest.slice(firstQuestion);
}

function interrupt(entry: KatataganEntry): KatataganEntry {
  return entry.kind === 'message' && entry.status === 'loading'
    ? { ...entry, status: 'error' }
    : entry;
}

function toStored(entry: KatataganEntry): StoredEntry {
  return entry.kind === 'message'
    ? { ...entry, askedAt: entry.askedAt.getTime() }
    : { ...entry, changedAt: entry.changedAt.getTime() };
}

/** Copies only the known fields, so nothing unexpected comes back in. */
function fromStored(entry: StoredEntry): KatataganEntry {
  if (entry.kind === 'place-change') {
    return {
      kind: 'place-change',
      id: entry.id,
      from: entry.from,
      place: entry.place,
      changedAt: new Date(entry.changedAt),
    };
  }

  const message: KatataganMessage = {
    kind: 'message',
    id: entry.id,
    question: entry.question,
    status: entry.status,
    location: entry.location,
    askedAt: new Date(entry.askedAt),
  };
  if (entry.answer) {
    message.answer = entry.answer;
  }
  if (entry.askedAgain) {
    message.askedAgain = true;
  }
  if (entry.error) {
    message.error = entry.error;
  }
  return message;
}

function isStoredConversation(value: unknown): value is StoredConversation {
  const candidate = value as StoredConversation;
  return (
    !!candidate &&
    typeof candidate === 'object' &&
    Number.isFinite(candidate.savedAt) &&
    Array.isArray(candidate.entries)
  );
}

function isStoredEntry(value: unknown): value is StoredEntry {
  const entry = value as StoredEntry;
  if (!entry || typeof entry !== 'object' || !Number.isInteger(entry.id)) {
    return false;
  }

  if (entry.kind === 'place-change') {
    return (
      isPlace(entry.from) &&
      isPlace(entry.place) &&
      Number.isFinite(entry.changedAt)
    );
  }

  return (
    entry.kind === 'message' &&
    typeof entry.question === 'string' &&
    ['loading', 'done', 'error'].includes(entry.status) &&
    (entry.location === null || isPlace(entry.location)) &&
    Number.isFinite(entry.askedAt) &&
    (entry.answer === undefined || isAnswer(entry.answer)) &&
    (entry.error === undefined || typeof entry.error === 'string') &&
    (entry.status !== 'done' || !!entry.answer)
  );
}

function isPlace(value: unknown): value is KatataganPlace {
  const place = value as KatataganPlace;
  return (
    !!place &&
    typeof place === 'object' &&
    Number.isFinite(place.lat) &&
    Number.isFinite(place.lng) &&
    Math.abs(place.lat) <= 90 &&
    Math.abs(place.lng) <= 180 &&
    (place.label === undefined || typeof place.label === 'string')
  );
}

function isAnswer(value: unknown): value is KatataganAnswer {
  const answer = value as KatataganAnswer;
  return (
    !!answer &&
    typeof answer === 'object' &&
    typeof answer.answer === 'string' &&
    Array.isArray(answer.sources) &&
    answer.sources.every(
      (source) => !!source && typeof source.title === 'string'
    )
  );
}
