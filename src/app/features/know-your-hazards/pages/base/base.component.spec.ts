import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  Router,
} from '@angular/router';
import {
  KatataganMessage,
  KatataganService,
} from '@core/services/katatagan.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { PH_DEFAULT_CENTER } from '@features/know-your-hazards/store/kyh.store';
import { BehaviorSubject, Subject } from 'rxjs';

import { BaseComponent } from './base.component';

describe('BaseComponent', () => {
  let component: BaseComponent;
  let fixture: ComponentFixture<BaseComponent>;
  let queryParams: BehaviorSubject<ParamMap>;
  let center: BehaviorSubject<{ lat: number; lng: number }>;
  let placeName: BehaviorSubject<string>;
  let asked: Subject<KatataganMessage>;
  let katataganService: jasmine.SpyObj<KatataganService>;

  const el = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);
  const nextTask = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    queryParams = new BehaviorSubject(convertToParamMap({}));
    center = new BehaviorSubject({ lat: 14.6551, lng: 121.0687 });
    placeName = new BehaviorSubject('Magsaysay Ave');
    asked = new Subject();
    katataganService = jasmine.createSpyObj<KatataganService>(
      'KatataganService',
      ['changePlace'],
      { asked$: asked.asObservable() }
    );

    await TestBed.configureTestingModule({
      declarations: [BaseComponent],
      providers: [
        {
          provide: KyhService,
          useValue: {
            center$: center.asObservable(),
            currentLocation$: placeName.asObservable(),
          },
        },
        { provide: KatataganService, useValue: katataganService },
        {
          provide: Router,
          useValue: {
            serializeUrl: () => '/bibliography',
            createUrlTree: () => ({}),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: queryParams.asObservable() },
        },
      ],
      // The sidebar's child components have their own tests.
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(BaseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens on the Nearby tab', () => {
    expect(el('#kyh-tab-nearby').getAttribute('aria-selected')).toBe('true');
    expect(el('#kyh-panel-nearby')).not.toBeNull();
    expect(el('#kyh-panel-ask')).toBeNull();
    expect(el('#kyh-panel-about')).toBeNull();
  });

  it('opens Ask Katatagan when the URL asks for it', () => {
    queryParams.next(convertToParamMap({ tab: 'ask' }));
    fixture.detectChanges();

    expect(el('#kyh-tab-ask').getAttribute('aria-selected')).toBe('true');
    expect(el('#kyh-panel-ask noah-ask-katatagan')).not.toBeNull();
  });

  it('ignores an unknown tab in the URL', () => {
    queryParams.next(convertToParamMap({ tab: 'nope' }));

    expect(component.activeTab).toBe('nearby');
  });

  it('switches tabs on click and with the arrow keys', () => {
    el('#kyh-tab-about').click();
    fixture.detectChanges();

    expect(el('#kyh-panel-about').textContent).toContain('Disclaimer');
    expect(el('#kyh-panel-nearby')).toBeNull();

    component.onTabKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.activeTab).toBe('ask');

    component.onTabKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.activeTab).toBe('about');
  });

  it('opens Ask Katatagan when a question is asked elsewhere, such as from the map', () => {
    const question = (text: string): KatataganMessage => ({
      kind: 'message',
      id: 1,
      question: text,
      status: 'loading',
      location: null,
      askedAt: new Date(),
    });
    el('#kyh-tab-about').click();
    fixture.detectChanges();

    asked.next(question('Is this spot prone to flooding?'));
    fixture.detectChanges();

    expect(el('#kyh-tab-ask').getAttribute('aria-selected')).toBe('true');
    expect(el('#kyh-panel-ask noah-ask-katatagan')).not.toBeNull();

    fixture.destroy();
    component.activeTab = 'nearby';
    asked.next(question('Another?'));
    expect(component.activeTab).toBe('nearby');
  });

  it('tells the conversation about each move of the pin once', async () => {
    await nextTask();
    expect(katataganService.changePlace).toHaveBeenCalledOnceWith({
      lat: 14.6551,
      lng: 121.0687,
      label: 'Magsaysay Ave',
    });
    katataganService.changePlace.calls.reset();

    // A pin drop sets the pin, then the place name.
    center.next({ lat: 14.65704, lng: 121.07214 });
    placeName.next('F. Agoncillo St');
    await nextTask();

    expect(katataganService.changePlace).toHaveBeenCalledOnceWith({
      lat: 14.65704,
      lng: 121.07214,
      label: 'F. Agoncillo St',
    });
  });

  it('does not count the unnamed starting place as a move', async () => {
    // A fresh page: the pin at its default place, with no name yet. A saved
    // conversation must not get a divider for it.
    center.next(PH_DEFAULT_CENTER);
    placeName.next('');
    await nextTask();

    expect(katataganService.changePlace).not.toHaveBeenCalled();

    center.next({ lat: 14.65704, lng: 121.07214 });
    placeName.next('F. Agoncillo St');
    await nextTask();

    expect(katataganService.changePlace).toHaveBeenCalledOnceWith({
      lat: 14.65704,
      lng: 121.07214,
      label: 'F. Agoncillo St',
    });
  });

  it('stops following the pin when the page closes', async () => {
    await nextTask();
    katataganService.changePlace.calls.reset();

    fixture.destroy();
    center.next({ lat: 14.65704, lng: 121.07214 });
    await nextTask();

    expect(katataganService.changePlace).not.toHaveBeenCalled();
  });
});
