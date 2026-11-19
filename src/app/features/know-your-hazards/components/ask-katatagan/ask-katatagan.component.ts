import {
  Component,
  ElementRef,
  EventEmitter,
  OnDestroy,
  OnInit,
  Output,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import {
  KatataganMessage,
  KatataganService,
} from '@core/services/katatagan.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { Observable, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

/** The Ask Katatagan tab of the Know Your Hazards sidebar. */
@Component({
  standalone: false,
  selector: 'noah-ask-katatagan',
  templateUrl: './ask-katatagan.component.html',
})
export class AskKatataganComponent implements OnInit, OnDestroy {
  /** Asks the sidebar to open the About tab, where the disclaimer lives. */
  @Output() openAbout = new EventEmitter<void>();
  messages$: Observable<KatataganMessage[]>;
  placeholder$: Observable<string>;
  questionCtrl = new FormControl('');
  private currentLocation = '';
  private latestKey = '';
  private messagesSub?: Subscription;

  sampleQuestions: string[] = [
    'What hazards affect this area?',
    'How susceptible is it to landslides or earthquakes?',
    'What should I prepare before a typhoon?',
  ];

  constructor(
    private host: ElementRef<HTMLElement>,
    private katataganService: KatataganService,
    private kyhService: KyhService
  ) {}

  ngOnInit(): void {
    this.messages$ = this.katataganService.messages$;
    // Keep the newest question and its reply in view, since the sidebar scrolls.
    this.messagesSub = this.messages$.subscribe((messages) => {
      const latest = messages[messages.length - 1];
      const key = latest ? `${latest.id}:${latest.status}` : '';
      if (key && key !== this.latestKey) {
        setTimeout(() => this.scrollToLatest());
      }
      this.latestKey = key;
    });
    this.placeholder$ = this.kyhService.currentLocation$.pipe(
      map((location) => {
        this.currentLocation = location || '';
        return location ? `Ask about ${location}…` : 'Ask about this place…';
      })
    );
  }

  /** Asks about the pin's point, so the reply is tied to the place shown. */
  ask(question: string): void {
    const text = (question || '').trim();
    if (!text) {
      return;
    }

    const { lat, lng } = this.kyhService.currentCoords;
    this.katataganService.send(text, {
      lat,
      lng,
      label: this.currentLocation || undefined,
    });
    this.questionCtrl.setValue('');
  }

  ngOnDestroy(): void {
    this.messagesSub?.unsubscribe();
  }

  /**
   * Scrolls the sidebar's own scroll area to the newest message. It must not
   * use scrollIntoView, which also shifts the panels around the sidebar.
   */
  private scrollToLatest(): void {
    let scroller = this.host.nativeElement.parentElement;
    while (
      scroller &&
      !/auto|scroll/.test(getComputedStyle(scroller).overflowY)
    ) {
      scroller = scroller.parentElement;
    }

    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  newConversation(): void {
    this.katataganService.clear();
  }

  trackById(_: number, message: KatataganMessage): number {
    return message.id;
  }
}
