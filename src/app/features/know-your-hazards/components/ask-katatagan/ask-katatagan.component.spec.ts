import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import {
  KatataganEntry,
  KatataganMessage,
  KatataganPlace,
  KatataganPlaceChange,
  KatataganService,
} from '@core/services/katatagan.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { HazardExposureLevel } from '@features/know-your-hazards/store/kyh.store';
import { BehaviorSubject } from 'rxjs';

import { AskKatataganComponent } from './ask-katatagan.component';

describe('AskKatataganComponent', () => {
  let component: AskKatataganComponent;
  let fixture: ComponentFixture<AskKatataganComponent>;
  let entries: BehaviorSubject<KatataganEntry[]>;
  let location: BehaviorSubject<string>;
  let pin: BehaviorSubject<{ lat: number; lng: number }>;
  let loading: BehaviorSubject<boolean>;
  let levels: Map<string, HazardExposureLevel>;
  let katataganService: jasmine.SpyObj<KatataganService>;
  let kyhService: {
    [key: string]: any;
    setCurrentLocation: jasmine.Spy;
    setCenter: jasmine.Spy;
    setCurrentCoords: jasmine.Spy;
  };

  const magsaysay: KatataganPlace = {
    lat: 14.6551,
    lng: 121.0687,
    label: 'Magsaysay Ave, U.P. Campus, Quezon City',
  };
  const agoncillo: KatataganPlace = {
    lat: 14.65704,
    lng: 121.07214,
    label: 'F. Agoncillo St, U.P. Campus, Quezon City',
  };
  const pointOf = ({ lat, lng }: KatataganPlace) => ({ lat, lng });
  /** A time today, which the conversation shows without a date. */
  const today = (hours: number, minutes: number) => {
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
  };
  const key = ({ lat, lng }: KatataganPlace) => `${lat},${lng}`;

  const el = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);
  const all = (selector: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(selector));
  const text = (selector: string) =>
    el(selector).textContent.replace(/\s+/g, ' ').trim();

  const message = (
    id: number,
    question: string,
    place: KatataganPlace | null,
    changes: Partial<KatataganMessage> = {}
  ): KatataganMessage => ({
    kind: 'message',
    id,
    question,
    status: 'done',
    location: place,
    askedAt: today(10, 12),
    answer: {
      question,
      answer: 'A reply',
      sources: [{ title: 'Source one' }, { title: 'Source two' }],
    },
    ...changes,
  });
  const placeChange = (
    id: number,
    from: KatataganPlace,
    place: KatataganPlace
  ): KatataganPlaceChange => ({
    kind: 'place-change',
    id,
    from,
    place,
    changedAt: today(10, 16),
  });

  /** Shows a conversation with the pin at `place`. */
  const show = (list: KatataganEntry[], place = magsaysay) => {
    pin.next(pointOf(place));
    entries.next(list);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    entries = new BehaviorSubject<KatataganEntry[]>([]);
    location = new BehaviorSubject('Magsaysay Ave');
    pin = new BehaviorSubject(pointOf(magsaysay));
    loading = new BehaviorSubject(false);
    levels = new Map();
    katataganService = jasmine.createSpyObj<KatataganService>(
      'KatataganService',
      ['send', 'clear'],
      { entries$: entries.asObservable() }
    );
    kyhService = {
      currentLocation$: location.asObservable(),
      center$: pin.asObservable(),
      isLoading$: loading.asObservable(),
      get center() {
        return pin.value;
      },
      // The map camera, which a pin drop leaves behind.
      currentCoords: { lat: 14.6, lng: 121.0 },
      levelsAt: (place: KatataganPlace) => levels.get(key(place)),
      setCurrentLocation: jasmine.createSpy('setCurrentLocation'),
      setCenter: jasmine.createSpy('setCenter'),
      setCurrentCoords: jasmine.createSpy('setCurrentCoords'),
    };

    await TestBed.configureTestingModule({
      declarations: [AskKatataganComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: KatataganService, useValue: katataganService },
        { provide: KyhService, useValue: kyhService },
      ],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(AskKatataganComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('names the current place in the chat box', () => {
    const input = el('#kyh-ask-box') as HTMLInputElement;
    expect(input.placeholder).toBe('Ask about Magsaysay Ave…');

    location.next('');
    fixture.detectChanges();
    expect(input.placeholder).toBe('Ask about this place…');
  });

  it("sends a typed question with the pin's point, then clears the box", () => {
    pin.next(pointOf(agoncillo));
    component.questionCtrl.setValue('  Is it safe here?  ');

    el('form').dispatchEvent(new Event('submit'));

    // The pin, not the map camera, which stays behind after a pin drop.
    expect(katataganService.send).toHaveBeenCalledWith('Is it safe here?', {
      ...pointOf(agoncillo),
      label: 'Magsaysay Ave',
    });
    expect(component.questionCtrl.value).toBe('');
  });

  it('does not send an empty question', () => {
    component.ask('   ');

    expect(katataganService.send).not.toHaveBeenCalled();
  });

  it('asks a sample question when its chip is clicked', () => {
    el('[data-testid="kyh-sample-question"]').click();

    expect(katataganService.send).toHaveBeenCalledWith(
      component.sampleQuestions[0],
      jasmine.objectContaining(pointOf(magsaysay))
    );
  });

  it('hides the sample questions once the conversation has started', () => {
    expect(el('[data-testid="kyh-sample-question"]')).not.toBeNull();

    show([message(1, 'First?', magsaysay)]);

    expect(el('[data-testid="kyh-sample-question"]')).toBeNull();
  });

  it('shows each question with its reply, and marks sample replies', () => {
    show([
      message(1, 'First?', magsaysay, { status: 'loading', answer: undefined }),
      message(2, 'Second?', magsaysay, {
        answer: {
          question: 'Second?',
          answer: 'A reply',
          sources: [{ title: 'A source' }],
          isMock: true,
        },
      }),
    ]);

    const conversation = text('[data-testid="conversation"]');
    expect(all('[data-testid="chat-message"]').length).toBe(2);
    expect(conversation).toContain('Asking Katatagan');
    expect(conversation).toContain('A reply');
    expect(conversation).toContain('A source');
    expect(conversation).toContain('Sample reply');
  });

  it('scrolls only its own scroll area to the newest entry', fakeAsync(() => {
    const scroller = document.createElement('div');
    scroller.style.cssText = 'height: 120px; overflow-y: auto';
    const outer = document.createElement('div');
    outer.style.cssText = 'height: 100px; overflow: hidden';
    fixture.nativeElement.parentElement.appendChild(outer);
    outer.appendChild(scroller);
    scroller.appendChild(fixture.nativeElement);

    show([message(1, 'First?', magsaysay, { status: 'loading' })]);
    tick();

    expect(scroller.scrollTop).toBeGreaterThan(0);
    expect(outer.scrollTop).toBe(0);

    // A place change scrolls its divider into view too.
    scroller.scrollTop = 0;
    show([
      message(1, 'First?', magsaysay, { status: 'loading' }),
      placeChange(2, magsaysay, agoncillo),
    ]);
    tick();

    expect(scroller.scrollTop).toBeGreaterThan(0);
    outer.remove();
  }));

  it('starts a new conversation', () => {
    show([message(1, 'First?', magsaysay, { status: 'error' })]);

    el('[data-testid="new-conversation"]').click();

    expect(katataganService.clear).toHaveBeenCalled();
  });

  it('tags answers blue for the pin and gray for earlier places', () => {
    show(
      [
        message(1, 'Is my location prone to flooding?', magsaysay),
        placeChange(2, magsaysay, agoncillo),
        message(3, 'What hazards affect this area?', agoncillo),
      ],
      agoncillo
    );

    const [earlier, current] = all('[data-testid="place-tag"]');
    expect(earlier.textContent.trim()).toBe(
      'At the pin · Magsaysay Ave, U.P. Campus'
    );
    expect(earlier.getAttribute('data-current')).toBe('false');
    expect(earlier.title).toBe('14.65510, 121.06870');
    expect(current.textContent.trim()).toBe(
      'At the pin · F. Agoncillo St, U.P. Campus'
    );
    expect(current.getAttribute('data-current')).toBe('true');
    // Only the earlier answer offers to move the pin back.
    expect(all('[data-testid="show-on-map"]').length).toBe(1);
  });

  it('gives no tag to an answer that used no place', () => {
    show([message(1, 'What is a storm surge?', null)]);

    expect(el('[data-testid="place-tag"]')).toBeNull();
    expect(el('[data-testid="show-on-map"]')).toBeNull();
  });

  it('names each answer by its question and place tag', () => {
    show([message(1, 'Is my location prone to flooding?', magsaysay)]);

    const name = el('[data-testid="chat-message"]')
      .getAttribute('aria-labelledby')
      .split(' ')
      .map((id) => el(`#${id}`).textContent.trim())
      .join(' ');
    expect(name).toBe(
      'Is my location prone to flooding? At the pin · Magsaysay Ave, U.P. Campus'
    );
  });

  it('moves the pin back with "Show on map"', () => {
    show(
      [message(1, 'Is my location prone to flooding?', magsaysay)],
      agoncillo
    );

    el('[data-testid="show-on-map"]').click();

    expect(kyhService.setCurrentLocation).toHaveBeenCalledWith(magsaysay.label);
    expect(kyhService.setCenter).toHaveBeenCalledWith(pointOf(magsaysay));
    expect(kyhService.setCurrentCoords).toHaveBeenCalledWith(
      pointOf(magsaysay)
    );
  });

  it('shows when each question was asked, and which were asked again', () => {
    show(
      [
        message(1, 'Is my location prone to flooding?', magsaysay),
        placeChange(2, magsaysay, agoncillo),
        message(3, 'Is my location prone to flooding?', agoncillo, {
          askedAgain: true,
          askedAt: today(10, 17),
        }),
      ],
      agoncillo
    );

    expect(
      all('[data-testid="asked-at"]').map((e) => e.textContent.trim())
    ).toEqual(['10:12 AM', 'Asked again here · 10:17 AM']);
  });

  it('adds the date to questions and moves from earlier days', () => {
    show(
      [
        message(1, 'Is my location prone to flooding?', magsaysay, {
          askedAt: new Date(2025, 10, 18, 10, 12),
        }),
        {
          ...placeChange(2, magsaysay, agoncillo),
          changedAt: new Date(2025, 10, 18, 10, 16),
        },
      ],
      agoncillo
    );

    expect(text('[data-testid="asked-at"]')).toBe('Nov 18, 2025, 10:12 AM');
    expect(text('[data-testid="place-change"]')).toContain(
      '· Nov 18, 2025, 10:16 AM'
    );
  });

  it('folds the sources of answers about earlier places', () => {
    show(
      [message(1, 'Is my location prone to flooding?', magsaysay)],
      agoncillo
    );

    const toggle = el('[data-testid="sources-toggle"]');
    expect(el('[data-testid="sources"]')).toBeNull();
    expect(toggle.textContent.trim()).toBe('Show sources (2)');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    toggle.click();
    fixture.detectChanges();

    expect(text('[data-testid="sources"]')).toContain('Source two');
    expect(toggle.textContent.trim()).toBe('Hide sources');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    // Back at that place, the sources show in full again.
    show([message(1, 'Is my location prone to flooding?', magsaysay)]);
    expect(el('[data-testid="sources-toggle"]')).toBeNull();
    expect(el('[data-testid="sources"]')).not.toBeNull();
  });

  it('shows a place change and the levels that changed', () => {
    levels.set(key(magsaysay), {
      flood: 'medium',
      landslide: 'little to none',
      'storm-surge': 'little to none',
    });
    loading.next(true);
    show(
      [
        message(1, 'Is my location prone to flooding?', magsaysay),
        placeChange(2, magsaysay, agoncillo),
      ],
      agoncillo
    );

    expect(text('[data-testid="place-change"]')).toContain(
      'Location changed to F. Agoncillo St, U.P. Campus · 10:16 AM'
    );
    expect(text('[data-testid="level-changes"]')).toBe(
      'Checking hazard levels…'
    );

    levels.set(key(agoncillo), {
      flood: 'little to none',
      landslide: 'little to none',
      'storm-surge': 'little to none',
    });
    loading.next(false);
    fixture.detectChanges();

    expect(text('[data-testid="level-changes"]')).toBe(
      'Flood: MEDIUM → LITTLE TO NONE'
    );
  });

  it('leaves out the levels when those of the earlier place are unknown', () => {
    loading.next(true);
    show(
      [message(1, 'Q?', magsaysay), placeChange(2, magsaysay, agoncillo)],
      agoncillo
    );

    expect(el('[data-testid="level-changes"]')).toBeNull();
  });

  it('says so when the hazard levels are the same', () => {
    const same: HazardExposureLevel = {
      flood: 'low',
      landslide: 'low',
      'storm-surge': 'little to none',
    };
    levels.set(key(magsaysay), same);
    levels.set(key(agoncillo), same);

    show(
      [message(1, 'Q?', magsaysay), placeChange(2, magsaysay, agoncillo)],
      agoncillo
    );

    expect(text('[data-testid="level-changes"]')).toBe(
      'Hazard levels are the same'
    );
  });

  it('asks the last question again for the new place, once', () => {
    location.next(agoncillo.label);
    show(
      [
        message(1, 'Is my location prone to flooding?', magsaysay),
        placeChange(2, magsaysay, agoncillo),
      ],
      agoncillo
    );

    const button = el('[data-testid="ask-again"]');
    expect(button.getAttribute('aria-label')).toBe(
      'Ask again here: Is my location prone to flooding?'
    );
    button.click();

    expect(katataganService.send).toHaveBeenCalledWith(
      'Is my location prone to flooding?',
      { ...pointOf(agoncillo), label: agoncillo.label },
      { askedAgain: true }
    );

    // Once a question follows the divider, the button goes.
    show(
      [
        message(1, 'Is my location prone to flooding?', magsaysay),
        placeChange(2, magsaysay, agoncillo),
        message(3, 'Is my location prone to flooding?', agoncillo, {
          askedAgain: true,
        }),
      ],
      agoncillo
    );
    expect(el('[data-testid="ask-again"]')).toBeNull();
  });

  it('announces each place change once', () => {
    const announcer = () => text('[data-testid="place-announcer"]');
    show([message(1, 'Q?', magsaysay)]);
    expect(announcer()).toBe('');

    show(
      [message(1, 'Q?', magsaysay), placeChange(2, magsaysay, agoncillo)],
      agoncillo
    );
    expect(announcer()).toBe(
      'Location changed to F. Agoncillo St, U.P. Campus'
    );

    // The levels arriving later do not repeat it.
    loading.next(false);
    fixture.detectChanges();
    expect(announcer()).toBe(
      'Location changed to F. Agoncillo St, U.P. Campus'
    );

    // Moving back removes the divider, and is announced too.
    show([message(1, 'Q?', magsaysay)]);
    expect(announcer()).toBe('Location changed to Magsaysay Ave, U.P. Campus');

    // A new conversation somewhere else is not a move.
    show([]);
    show([message(3, 'Q?', agoncillo)], agoncillo);
    expect(announcer()).toBe('Location changed to Magsaysay Ave, U.P. Campus');
  });

  it('does not announce a move made before the tab opened', () => {
    entries.next([
      message(1, 'Q?', magsaysay),
      placeChange(2, magsaysay, agoncillo),
    ]);
    fixture.destroy();

    fixture = TestBed.createComponent(AskKatataganComponent);
    fixture.detectChanges();

    expect(text('[data-testid="place-announcer"]')).toBe('');
    expect(el('[data-testid="place-change"]')).not.toBeNull();
  });
});
