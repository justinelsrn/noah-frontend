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
  KatataganEntry,
  KatataganMessage,
  KatataganPlace,
  KatataganPlaceChange,
  KatataganService,
  samePlace,
} from '@core/services/katatagan.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { HazardType } from '@features/know-your-hazards/store/kyh.store';
import { combineLatest, Observable, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

/** The place tag on an answer: blue for the pin's place, gray for earlier places. */
type PlaceTag = { text: string; coords: string; current: boolean };

type MessageItem = {
  kind: 'message';
  id: number;
  message: KatataganMessage;
  tag: PlaceTag | null;
  /** True when the question was about an earlier place than the pin's. */
  earlier: boolean;
  /** The date pipe format for the time asked. */
  timeFormat: string;
};

type PlaceChangeItem = {
  kind: 'place-change';
  id: number;
  change: KatataganPlaceChange;
  text: string;
  timeFormat: string;
  /** How the hazard levels changed, once the levels of both places are known. */
  levels: string | null;
  /** The question "Ask again here" repeats, while nothing was asked after the move. */
  askAgain: string | null;
};

export type ConversationItem = MessageItem | PlaceChangeItem;

const HAZARDS: { type: HazardType; name: string }[] = [
  { type: 'flood', name: 'Flood' },
  { type: 'landslide', name: 'Landslide' },
  { type: 'storm-surge', name: 'Storm surge' },
];

/** The Ask Katatagan tab of the Know Your Hazards sidebar. */
@Component({
  standalone: false,
  selector: 'noah-ask-katatagan',
  templateUrl: './ask-katatagan.component.html',
  // Grows with the tab, so the question box sits at the bottom of the sidebar.
  host: { class: 'flex-1 flex flex-col' },
})
export class AskKatataganComponent implements OnInit, OnDestroy {
  /** Asks the sidebar to open the About tab, where the disclaimer lives. */
  @Output() openAbout = new EventEmitter<void>();
  items$: Observable<ConversationItem[]>;
  placeholder$: Observable<string>;
  questionCtrl = new FormControl('');
  /** Read out once for each place change, by a status region. */
  announcement = '';
  /** Answers about earlier places whose sources were opened. */
  openSources = new Set<number>();
  private currentLocation = '';
  private latestKey = '';
  /** Where the conversation is. `undefined` until the first update. */
  private conversationPlace: KatataganPlace | null | undefined;
  private entriesSub?: Subscription;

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
    const entries$ = this.katataganService.entries$;
    this.entriesSub = entries$.subscribe((entries) => {
      this.followLatest(entries);
      this.announcePlaceChange(entries);
    });
    this.items$ = combineLatest([
      entries$,
      this.kyhService.center$,
      this.kyhService.isLoading$,
    ]).pipe(
      map(([entries, pin, loading]) => this.toItems(entries, pin, loading))
    );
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

    this.katataganService.send(text, this.pinPlace());
    this.questionCtrl.setValue('');
  }

  /** Runs the last question again for the pin's new place. */
  askAgain(question: string): void {
    this.katataganService.send(question, this.pinPlace(), {
      askedAgain: true,
    });
  }

  /** Moves the pin back to an earlier answer's place, which is a place change. */
  showOnMap(place: KatataganPlace): void {
    const { lat, lng } = place;
    this.kyhService.setCurrentLocation(place.label || '');
    this.kyhService.setCenter({ lat, lng });
    this.kyhService.setCurrentCoords({ lat, lng });
  }

  toggleSources(id: number): void {
    if (!this.openSources.delete(id)) {
      this.openSources.add(id);
    }
  }

  ngOnDestroy(): void {
    this.entriesSub?.unsubscribe();
  }

  newConversation(): void {
    this.katataganService.clear();
  }

  /** The answer's lines, without the blank ones. */
  answerLines(answer: string): string[] {
    return (answer || '')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  }

  trackById(_: number, item: ConversationItem): number {
    return item.id;
  }

  /**
   * The pin and its place name. The pin is `center`: a pin drop moves it,
   * but leaves `currentCoords`, the map camera, behind.
   */
  private pinPlace(): KatataganPlace {
    const { lat, lng } = this.kyhService.center;
    return { lat, lng, label: this.currentLocation || undefined };
  }

  /**
   * @param loading whether the pin's hazard levels are loading. The divider
   * for the pin's place says so, then shows the changes in the same line.
   */
  private toItems(
    entries: KatataganEntry[],
    pin: { lat: number; lng: number },
    loading: boolean
  ): ConversationItem[] {
    return entries.map((entry, index) => {
      if (entry.kind === 'place-change') {
        const isLast = index === entries.length - 1;
        const checking = loading && samePlace(entry.place, pin);
        return {
          kind: 'place-change',
          id: entry.id,
          change: entry,
          text: `Location changed to ${shortName(entry.place)}`,
          timeFormat: timeFormat(entry.changedAt),
          levels: this.levelChanges(entry, checking),
          askAgain: isLast ? lastQuestion(entries) : null,
        };
      }

      const earlier = !!entry.location && !samePlace(entry.location, pin);
      return {
        kind: 'message',
        id: entry.id,
        message: entry,
        earlier,
        timeFormat: timeFormat(entry.askedAt),
        tag: entry.location
          ? {
              text: `At the pin · ${shortName(entry.location)}`,
              coords: coordsText(entry.location),
              current: !earlier,
            }
          : null,
      };
    });
  }

  /** "Flood: MEDIUM → LITTLE TO NONE", in the hazard buttons' words. */
  private levelChanges(
    change: KatataganPlaceChange,
    checking: boolean
  ): string | null {
    const before = this.kyhService.levelsAt(change.from);
    if (!before) {
      return null;
    }
    // A point assessed before keeps its levels, even while they reload.
    const after = this.kyhService.levelsAt(change.place);
    if (!after) {
      return checking ? 'Checking hazard levels…' : null;
    }

    const changes = HAZARDS.filter(
      ({ type }) => before[type] !== after[type]
    ).map(
      ({ type, name }) =>
        `${name}: ${before[type].toUpperCase()} → ${after[type].toUpperCase()}`
    );
    return changes.length ? changes.join(' · ') : 'Hazard levels are the same';
  }

  /** Keeps the newest entry in view, since the sidebar scrolls. */
  private followLatest(entries: KatataganEntry[]): void {
    const latest = entries[entries.length - 1];
    let key = '';
    if (latest?.kind === 'message') {
      key = `${latest.id}:${latest.status}`;
    } else if (latest) {
      key = `${latest.id}:${latest.place.lat},${latest.place.lng}`;
    }

    if (key && key !== this.latestKey) {
      setTimeout(() => this.scrollToLatest());
    }
    this.latestKey = key;
  }

  /** Announces a move of the conversation's place, once per move. */
  private announcePlaceChange(entries: KatataganEntry[]): void {
    const place = placeOf(entries);
    const moved =
      this.conversationPlace &&
      place &&
      !samePlace(this.conversationPlace, place);
    if (moved) {
      const text = `Location changed to ${shortName(place)}`;
      // Two places can share a name. A changed space makes the region speak again.
      this.announcement = text === this.announcement ? `${text}\u00a0` : text;
    }
    this.conversationPlace = place;
  }

  /**
   * Scrolls the sidebar's own scroll area to the newest entry. It must not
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
}

/** The first two parts of a place name, such as "F. Agoncillo St, U.P. Campus". */
function shortName(place: KatataganPlace): string {
  const parts = (place.label || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts.slice(0, 2).join(', ') : coordsText(place);
}

function coordsText({ lat, lng }: KatataganPlace): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/**
 * The time alone for today, and the date too for earlier days, since a saved
 * conversation can span several days: "10:12 AM", "Nov 18, 10:12 AM".
 */
function timeFormat(date: Date): string {
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return 'h:mm a';
  }
  return date.getFullYear() === now.getFullYear()
    ? 'MMM d, h:mm a'
    : 'MMM d, y, h:mm a';
}

/** The latest question, which "Ask again here" repeats. */
function lastQuestion(entries: KatataganEntry[]): string | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.kind === 'message') {
      return entry.question;
    }
  }
  return null;
}

/** Where the conversation is: the latest move, or the last question's place. */
function placeOf(entries: KatataganEntry[]): KatataganPlace | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.kind === 'place-change') {
      return entry.place;
    }
    if (entry.location) {
      return entry.location;
    }
  }
  return null;
}
