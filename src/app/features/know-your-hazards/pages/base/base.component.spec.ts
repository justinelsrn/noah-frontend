import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  ParamMap,
  Router,
} from '@angular/router';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { BehaviorSubject, of } from 'rxjs';

import { BaseComponent } from './base.component';

describe('BaseComponent', () => {
  let component: BaseComponent;
  let fixture: ComponentFixture<BaseComponent>;
  let queryParams: BehaviorSubject<ParamMap>;

  const el = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);

  beforeEach(async () => {
    queryParams = new BehaviorSubject(convertToParamMap({}));

    await TestBed.configureTestingModule({
      declarations: [BaseComponent],
      providers: [
        { provide: KyhService, useValue: { currentLocation$: of('') } },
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
});
