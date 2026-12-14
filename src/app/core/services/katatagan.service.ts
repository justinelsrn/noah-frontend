import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { KatataganStorageService } from './katatagan-storage.service';
import { PsgcService } from './psgc.service';

/** The point a question is about (the map pin), with its place name if known. */
export type KatataganPlace = { lat: number; lng: number; label?: string };

/** A place in the PSA's Philippine Standard Geographic Code. */
export type KatataganPsgcPlace = {
  psgc: string;
  name: string;
  /** `city`, `sub-municipality` or `barangay`. */
  level: string;
  /** For an uncovered barangay or district: its city or municipality. */
  lgu?: KatataganPsgcPlace;
};

/** The body of `POST {apiUrl}/chat` (see the Katatagan API.md). */
export type KatataganChatRequest = {
  question: string;
  /** The 10-digit PSGC code of a covered city, Manila district or barangay. */
  location: string;
  /**
   * `true` (the API's default) lets the API summarise with its LLM when the
   * server has one configured; `false` forces quoted (extractive) answers.
   */
  use_llm?: boolean;
  /** `false` leaves out the diagnostic `telemetry` object. */
  telemetry?: boolean;
};

export type KatataganChatSource = {
  id: number;
  title: string;
  page?: number | null;
  year?: string | null;
  filename?: string;
  snippet?: string;
  /** `false` for passages that were retrieved but not cited. */
  cited?: boolean;
  lgu?: string;
};

/** The reply of `POST {apiUrl}/chat`. Refusals are replies too. */
export type KatataganChatResponse = {
  /** `generated`, `extractive`, `refusal`, `scope-refusal`, `out-of-scope`, `blocked` or `inventory`. */
  mode: string;
  language?: string;
  /** The place asked about, with its official PSA name. */
  location?: KatataganPsgcPlace;
  /**
   * The place whose pages the answer comes from: the barangay (or Manila
   * district) when its own pages answer the question, otherwise its city.
   */
  answer_scope?: KatataganPsgcPlace;
  /** Set when the answer covers a larger place than the one asked about. */
  scope_note?: string;
  /** The city whose documents were searched. */
  lgu?: string;
  lgu_psgc?: string;
  scope?: string;
  /** Markdown, with [n] markers that point to `sources[].id`. */
  answer: string;
  bullets?: { text: string; source_ids: number[] }[];
  sources?: KatataganChatSource[];
  /** Why the answer is the extractive version, when it is. */
  llm_note?: string | null;
  cached?: boolean;
  api_version?: string;
  /** True when the reply comes from KatataganMockInterceptor. */
  isMock?: boolean;
};

/** The body of every error reply of the Katatagan API. */
export type KatataganApiError = {
  error: string;
  error_code: string;
  covered?: { lgu: string; lgu_full?: string; psgc: string }[];
  place?: KatataganPsgcPlace;
};

export type KatataganSource = {
  /** The number the answer's [n] markers use. */
  id?: number;
  title: string;
  page?: number;
  year?: string;
  publisher?: string;
  date?: string;
  url?: string;
};

export type KatataganAnswer = {
  question: string;
  answer: string;
  sources: KatataganSource[];
  /** How the API answered, such as `generated` or `refusal`. */
  mode?: string;
  /** The place the API answered for. */
  place?: KatataganPsgcPlace;
  /** The place whose pages the answer comes from (see `answer_scope`). */
  scope?: KatataganPsgcPlace;
  /** Why the answer covers a larger place than the pin's barangay. */
  scopeNote?: string;
  /** Why there is no AI summary, when there is none. */
  note?: string;
  /** True when the reply comes from the mock API, not the real service. */
  isMock?: boolean;
};

/** A failed question, with words to show the user. */
export class KatataganError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'KatataganError';
  }
}

export const KATATAGAN_DEFAULT_ERROR =
  'Katatagan could not answer right now. Please try again.';

/** A question and its reply. */
export type KatataganMessage = {
  kind: 'message';
  id: number;
  question: string;
  status: 'loading' | 'done' | 'error';
  answer?: KatataganAnswer;
  /** Why the question failed, in words for the user. */
  error?: string;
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
   * It is saved in the browser, so it survives closing the tab or the
   * browser, until it expires or the user starts a new conversation.
   */
  readonly entries$ = this.entriesSubject.asObservable();

  private askedSubject = new Subject<KatataganMessage>();

  /**
   * Each new question as it is asked, wherever on the page it came from,
   * such as the map's Ask popover. The sidebar opens its Ask tab for it.
   */
  readonly asked$ = this.askedSubject.asObservable();

  constructor(
    private http: HttpClient,
    private storage: KatataganStorageService,
    private psgc: PsgcService
  ) {
    this.show(this.storage.load());
    // Another tab changed the conversation: follow it, without saving it back.
    this.storage.changes$.subscribe((entries) => this.show(entries));
  }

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
    this.commit([...this.entriesSubject.value, message]);
    this.askedSubject.next(message);

    this.ask(text, location).subscribe({
      next: (answer) => this.update(id, { status: 'done', answer }),
      error: (error) => {
        console.error({ error });
        this.update(id, {
          status: 'error',
          error:
            error instanceof KatataganError
              ? error.message
              : KATATAGAN_DEFAULT_ERROR,
        });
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
        this.commit(before);
      }
      return;
    }

    if (pending && samePlace(pending.place, place)) {
      // Same point, perhaps with its name now known: keep the time of the move.
      if (pending.place.label !== place.label) {
        this.commit([...before, { ...pending, place }]);
      }
      return;
    }

    this.commit([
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

  /** Starts a new conversation, which also deletes the saved copy. */
  clear(): void {
    this.commit([]);
  }

  private update(id: number, changes: Partial<KatataganMessage>): void {
    const entries = this.entriesSubject.value;
    // Another tab may have started a new conversation in the meantime.
    if (!entries.some((entry) => entry.kind === 'message' && entry.id === id)) {
      return;
    }

    this.commit(
      entries.map((entry) =>
        entry.kind === 'message' && entry.id === id
          ? { ...entry, ...changes }
          : entry
      )
    );
  }

  /** Shows a change made here, and saves it for the next visit and other tabs. */
  private commit(entries: KatataganEntry[]): void {
    this.entriesSubject.next(entries);
    this.storage.save(entries);
  }

  /** Shows a saved conversation. New ids continue after the ones in it. */
  private show(entries: KatataganEntry[]): void {
    const lastId = entries.reduce((max, entry) => Math.max(max, entry.id), 0);
    this.nextId = Math.max(this.nextId, lastId + 1);
    this.entriesSubject.next(entries);
  }

  /**
   * Sends a question to the Katatagan API, `POST {apiUrl}/chat`. The API
   * takes the place as a PSGC code, so the point is first looked up in the
   * barangay map. With `environment.katatagan.useMock` on, the reply comes
   * from KatataganMockInterceptor instead.
   * Fails with a KatataganError, whose message can be shown as it is.
   */
  ask(
    question: string,
    location: KatataganPlace | null = null
  ): Observable<KatataganAnswer> {
    if (!location) {
      return throwError(
        () =>
          new KatataganError(
            'location_required',
            'Drop a pin on the map so Katatagan knows which place you mean.'
          )
      );
    }

    return this.psgc.fromPoint(location.lat, location.lng).pipe(
      catchError((error) => {
        console.error({ error });
        return throwError(
          () =>
            new KatataganError('psgc_lookup_failed', KATATAGAN_DEFAULT_ERROR)
        );
      }),
      switchMap((psgc) => {
        // No barangay here: at sea, or outside the Philippines.
        if (!psgc) {
          return of(notCovered(question));
        }
        // The API answers from the barangay's own pages when its city's
        // documents mention it, and city-wide otherwise.
        const body: KatataganChatRequest = {
          question,
          location: psgc,
          use_llm: environment.katatagan.useLlm,
          telemetry: false,
        };
        return this.http.post<KatataganChatResponse>(chatUrl(), body).pipe(
          map((reply) => toAnswer(question, reply)),
          catchError((error) => {
            const covered = notCoveredReply(question, error);
            return covered ? of(covered) : throwError(() => toError(error));
          })
        );
      })
    );
  }
}

/** `POST` here to ask a question. */
export function chatUrl(): string {
  return `${environment.katatagan.apiUrl.replace(/\/+$/, '')}/chat`;
}

/** The reply as the conversation shows it. */
function toAnswer(
  question: string,
  reply: KatataganChatResponse
): KatataganAnswer {
  const sources = (reply.sources || []).filter(
    (source) => source.cited !== false
  );
  const answer: KatataganAnswer = {
    question,
    answer: plainText(reply.answer || ''),
    mode: reply.mode,
    sources: sources.map((source) => {
      const shown: KatataganSource = { id: source.id, title: source.title };
      if (source.page) {
        shown.page = source.page;
      }
      if (source.year) {
        shown.year = source.year;
      }
      return shown;
    }),
  };
  if (reply.location) {
    answer.place = reply.location;
  }
  if (reply.answer_scope) {
    answer.scope = reply.answer_scope;
  }
  if (reply.scope_note) {
    answer.scopeNote = reply.scope_note;
  }
  if (reply.llm_note) {
    answer.note = reply.llm_note;
  }
  if (reply.isMock) {
    answer.isMock = true;
  }
  return answer;
}

/**
 * The answer's Markdown as plain text: bold and italics lose their marks,
 * while list dashes, line breaks and [n] markers stay.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1$2')
    .replace(/(^|[^_\w])_(?!\s)(.+?)_(?!\w)/g, '$1$2')
    .replace(/^\s*[*+] /gm, '- ')
    .trim();
}

/** The API's error codes for a place Katatagan does not answer for. */
const NOT_COVERED_CODES = ['psgc_not_covered', 'psgc_unknown', 'psgc_invalid'];

/**
 * The reply for a place outside Katatagan's coverage. It is a reply, not
 * a failure: asking is allowed anywhere, and the user learns the place is
 * not covered yet.
 */
export function notCovered(
  question: string,
  place?: KatataganPsgcPlace,
  covered: string[] = []
): KatataganAnswer {
  const list = covered.length
    ? ` For now it answers only for ${joinNames(covered)}.`
    : '';
  const answer: KatataganAnswer = {
    question,
    answer: `Katatagan does not cover ${
      place?.name || 'this place'
    } yet.${list}`,
    sources: [],
    mode: 'not-covered',
  };
  if (place) {
    answer.place = place;
  }
  return answer;
}

/** The not-covered reply for an API error about the place, or `null`. */
function notCoveredReply(
  question: string,
  error: unknown
): KatataganAnswer | null {
  const body = (
    error instanceof HttpErrorResponse ? error.error || {} : {}
  ) as Partial<KatataganApiError>;
  if (!NOT_COVERED_CODES.includes(body.error_code)) {
    return null;
  }
  const covered = (body.covered || []).map((city) => city.lgu_full || city.lgu);
  // A barangay is not covered because its city is not: name the city.
  return notCovered(question, body.place?.lgu || body.place, covered);
}

/** An API failure, with words for the user. */
function toError(error: unknown): KatataganError {
  const response = error instanceof HttpErrorResponse ? error : null;
  const body = (response?.error || {}) as Partial<KatataganApiError>;
  const code = body.error_code || `http_${response?.status ?? 'unknown'}`;

  switch (body.error_code) {
    case 'question_too_long':
      return new KatataganError(
        code,
        'That question is too long. Please shorten it and try again.'
      );
  }

  if (response?.status === 0) {
    return new KatataganError(
      code,
      'Katatagan could not be reached. Please check your connection and try again.'
    );
  }
  return new KatataganError(code, KATATAGAN_DEFAULT_ERROR);
}

/** "A, B and C". */
function joinNames(names: string[]): string {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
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
