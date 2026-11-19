import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import {
  KatataganMessage,
  KatataganService,
} from '@core/services/katatagan.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { BehaviorSubject } from 'rxjs';

import { AskKatataganComponent } from './ask-katatagan.component';

describe('AskKatataganComponent', () => {
  let component: AskKatataganComponent;
  let fixture: ComponentFixture<AskKatataganComponent>;
  let messages: BehaviorSubject<KatataganMessage[]>;
  let location: BehaviorSubject<string>;
  let katataganService: jasmine.SpyObj<KatataganService>;

  const coords = { lat: 14.65, lng: 121.07 };
  const el = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    messages = new BehaviorSubject<KatataganMessage[]>([]);
    location = new BehaviorSubject('Magsaysay Ave');
    katataganService = jasmine.createSpyObj<KatataganService>(
      'KatataganService',
      ['send', 'clear'],
      { messages$: messages.asObservable() }
    );

    await TestBed.configureTestingModule({
      declarations: [AskKatataganComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: KatataganService, useValue: katataganService },
        {
          provide: KyhService,
          useValue: {
            currentLocation$: location.asObservable(),
            currentCoords: coords,
          },
        },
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
    component.questionCtrl.setValue('  Is it safe here?  ');

    el('form').dispatchEvent(new Event('submit'));

    expect(katataganService.send).toHaveBeenCalledWith('Is it safe here?', {
      ...coords,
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
      jasmine.objectContaining(coords)
    );
  });

  it('shows each question with its reply, and marks sample replies', () => {
    messages.next([
      { id: 1, question: 'First?', status: 'loading' },
      {
        id: 2,
        question: 'Second?',
        status: 'done',
        answer: {
          question: 'Second?',
          answer: 'A reply',
          sources: [{ title: 'A source' }],
          isMock: true,
        },
      },
    ]);
    fixture.detectChanges();

    const text = el('[data-testid="conversation"]').textContent;
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="chat-message"]')
        .length
    ).toBe(2);
    expect(text).toContain('Asking Katatagan');
    expect(text).toContain('A reply');
    expect(text).toContain('A source');
    expect(text).toContain('Sample reply');
  });

  it('scrolls only its own scroll area to the newest message', fakeAsync(() => {
    const scroller = document.createElement('div');
    scroller.style.cssText = 'height: 120px; overflow-y: auto';
    const outer = document.createElement('div');
    outer.style.cssText = 'height: 100px; overflow: hidden';
    fixture.nativeElement.parentElement.appendChild(outer);
    outer.appendChild(scroller);
    scroller.appendChild(fixture.nativeElement);

    messages.next([{ id: 1, question: 'First?', status: 'loading' }]);
    fixture.detectChanges();
    tick();

    expect(scroller.scrollTop).toBeGreaterThan(0);
    expect(outer.scrollTop).toBe(0);
    outer.remove();
  }));

  it('starts a new conversation', () => {
    messages.next([{ id: 1, question: 'First?', status: 'error' }]);
    fixture.detectChanges();

    el('[data-testid="new-conversation"]').click();

    expect(katataganService.clear).toHaveBeenCalled();
  });
});
