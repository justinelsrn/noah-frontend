import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { BehaviorSubject, Observable } from 'rxjs';

export type KatataganAskRequest = {
  question: string;
  /** The place the question is about. `null` until place handling is built. */
  location: { lat: number; lng: number; label?: string } | null;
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

export type KatataganMessage = {
  id: number;
  question: string;
  status: 'loading' | 'done' | 'error';
  answer?: KatataganAnswer;
};

@Injectable({
  providedIn: 'root',
})
export class KatataganService {
  private nextId = 1;
  private messagesSubject = new BehaviorSubject<KatataganMessage[]>([]);

  /** The conversation so far. It lasts until the page is reloaded or cleared. */
  readonly messages$ = this.messagesSubject.asObservable();

  constructor(private http: HttpClient) {}

  /** Adds the question to the conversation and fills in the reply when it arrives. */
  send(
    question: string,
    location: KatataganAskRequest['location'] = null
  ): void {
    const text = (question || '').trim();
    if (!text) {
      return;
    }

    const id = this.nextId++;
    this.messagesSubject.next([
      ...this.messagesSubject.value,
      { id, question: text, status: 'loading' },
    ]);

    this.ask(text, location).subscribe({
      next: (answer) => this.update(id, { status: 'done', answer }),
      error: (error) => {
        console.error({ error });
        this.update(id, { status: 'error' });
      },
    });
  }

  clear(): void {
    this.messagesSubject.next([]);
  }

  private update(id: number, changes: Partial<KatataganMessage>): void {
    this.messagesSubject.next(
      this.messagesSubject.value.map((message) =>
        message.id === id ? { ...message, ...changes } : message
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
    location: KatataganAskRequest['location'] = null
  ): Observable<KatataganAnswer> {
    const body: KatataganAskRequest = { question, location };
    return this.http.post<KatataganAnswer>(environment.katatagan.askUrl, body);
  }
}
