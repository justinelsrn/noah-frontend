import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { BehaviorSubject, Observable } from 'rxjs';

/** The point a question is about (the map pin), with its place name if known. */
export type KatataganPlace = { lat: number; lng: number; label?: string };

export type KatataganAskRequest = {
  question: string;
  /** The place the question is about, or `null` when it has none. */
  location: KatataganPlace | null;
};

export type KatataganSource = {
  title: string;
  publisher?: string;
  date?: string;
  url?: string;
};

export type KatataganAnswer = {
  question: string;
  answer: string;
  sources: KatataganSource[];
  /** True when the reply comes from the mock API, not the real service. */
  isMock?: boolean;
};

/** A question and its reply. */
export type KatataganMessage = {
  kind: 'message';
  id: number;
  question: string;
  status: 'loading' | 'done' | 'error';
  answer?: KatataganAnswer;
  /** The place the question was about. It never changes afterwards. */
  location: KatataganPlace | null;
  askedAt: Date;
  /** True when the question was asked again after a place change. */
  askedAgain?: boolean;
};

/**
 * A divider that marks a move to another place mid-conversation. Moves made
 * before the next question share one divider, which shows the latest place.
 */
export type KatataganPlaceChange = {
  kind: 'place-change';
  id: number;
  /** Where the last question before the move was asked. */
  from: KatataganPlace;
  /** The latest place. */
  place: KatataganPlace;
  changedAt: Date;
};

export type KatataganEntry = KatataganMessage | KatataganPlaceChange;

/** True when two points are the same, to within about 10 cm. */
export function samePlace(
  a: { lat: number; lng: number } | null | undefined,
  b: { lat: number; lng: number } | null | undefined
): boolean {
  return (
    !!a &&
    !!b &&
    a.lat.toFixed(6) === b.lat.toFixed(6) &&
    a.lng.toFixed(6) === b.lng.toFixed(6)
  );
}

@Injectable({
  providedIn: 'root',
})
export class KatataganService {
  private nextId = 1;
  private entriesSubject = new BehaviorSubject<KatataganEntry[]>([]);

  /**
   * The conversation so far: questions, replies and place changes.
   * It lasts until the page is reloaded or cleared.
   */
  readonly entries$ = this.entriesSubject.asObservable();

  constructor(private http: HttpClient) {}

  /** Adds the question to the conversation and fills in the reply when it arrives. */
  send(
    question: string,
    location: KatataganPlace | null = null,
    options: { askedAgain?: boolean } = {}
  ): void {
    const text = (question || '').trim();
    if (!text) {
      return;
    }

    // A question about another place marks the move first, as a pin move does.
    if (location) {
      this.changePlace(location);
    }

    const id = this.nextId++;
    const message: KatataganMessage = {
      kind: 'message',
      id,
      question: text,
      status: 'loading',
      location,
      askedAt: new Date(),
    };
    if (options.askedAgain) {
      message.askedAgain = true;
    }
    this.entriesSubject.next([...this.entriesSubject.value, message]);

    this.ask(text, location).subscribe({
      next: (answer) => this.update(id, { status: 'done', answer }),
      error: (error) => {
        console.error({ error });
        this.update(id, { status: 'error' });
      },
    });
  }

  /**
   * Marks a move to `place`. Without a conversation it does nothing.
   * Moves made before the next question share one divider, and moving back
   * to where the last question was asked removes that divider.
   */
  changePlace(place: KatataganPlace): void {
    const entries = this.entriesSubject.value;
    const asked = lastAskedPlace(entries);
    if (!asked) {
      return;
    }

    const last = entries[entries.length - 1];
    const pending = last?.kind === 'place-change' ? last : null;
    const before = pending ? entries.slice(0, -1) : entries;

    if (samePlace(place, asked)) {
      if (pending) {
        this.entriesSubject.next(before);
      }
      return;
    }

    if (pending && samePlace(pending.place, place)) {
      // Same point, perhaps with its name now known: keep the time of the move.
      if (pending.place.label !== place.label) {
        this.entriesSubject.next([...before, { ...pending, place }]);
      }
      return;
    }

    this.entriesSubject.next([
      ...before,
      {
        kind: 'place-change',
        id: pending ? pending.id : this.nextId++,
        from: asked,
        place,
        changedAt: new Date(),
      },
    ]);
  }

  clear(): void {
    this.entriesSubject.next([]);
  }

  private update(id: number, changes: Partial<KatataganMessage>): void {
    this.entriesSubject.next(
      this.entriesSubject.value.map((entry) =>
        entry.kind === 'message' && entry.id === id
          ? { ...entry, ...changes }
          : entry
      )
    );
  }

  /**
   * Sends a question to the Katatagan API.
   * The URL comes from `environment.katatagan.askUrl`, which points to a
   * mock API for now (see KatataganMockInterceptor).
   */
  ask(
    question: string,
    location: KatataganPlace | null = null
  ): Observable<KatataganAnswer> {
    const body: KatataganAskRequest = { question, location };
    return this.http.post<KatataganAnswer>(environment.katatagan.askUrl, body);
  }
}

/** Where the last question with a place was asked. */
function lastAskedPlace(entries: KatataganEntry[]): KatataganPlace | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.kind === 'message' && entry.location) {
      return entry.location;
    }
  }
  return null;
}
