import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import {
  LocationSearchHistoryEntry,
  LocationSearchHistoryService,
} from '@core/services/location-search-history.service';
import { LocationService } from '@core/services/location.service';
import { MapService } from '@core/services/map.service';
import { GoogleAnalyticsService } from 'ngx-google-analytics';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { SearchComponent } from './search.component';

describe('SearchComponent', () => {
  let component: SearchComponent;
  let fixture: ComponentFixture<SearchComponent>;
  let mapService: jasmine.SpyObj<MapService>;
  let locationService: jasmine.SpyObj<LocationService>;
  let gaService: jasmine.SpyObj<GoogleAnalyticsService>;
  let historySubject: BehaviorSubject<LocationSearchHistoryEntry[]>;
  let historyService: jasmine.SpyObj<LocationSearchHistoryService>;

  const historyEntry: LocationSearchHistoryEntry = {
    mapboxId: 'mapbox.manila',
    name: 'Manila',
    address: 'Manila, Philippines',
    coordinates: [120.9842, 14.5995],
    searchedAt: Date.now(),
  };

  beforeEach(async () => {
    historySubject = new BehaviorSubject<LocationSearchHistoryEntry[]>([]);
    mapService = jasmine.createSpyObj<MapService>(
      'MapService',
      ['forwardGeocode', 'retrievePlace', 'reverseGeocode'],
      { address$: new Subject<string>() }
    );
    locationService = jasmine.createSpyObj<LocationService>('LocationService', [
      'getCurrentLocation',
    ]);
    gaService = jasmine.createSpyObj<GoogleAnalyticsService>(
      'GoogleAnalyticsService',
      ['event']
    );
    historyService = jasmine.createSpyObj<LocationSearchHistoryService>(
      'LocationSearchHistoryService',
      ['refresh', 'record', 'remove', 'toSelectedPlace'],
      { history$: historySubject.asObservable() }
    );
    historyService.refresh.and.callFake(() => historySubject.value);
    historyService.toSelectedPlace.and.callFake((entry) => ({
      geometry: { type: 'Point', coordinates: entry.coordinates },
      properties: {
        mapbox_id: entry.mapboxId,
        name: entry.name,
        full_address: entry.address,
      },
    }));
    mapService.forwardGeocode.and.returnValue(of({ suggestions: [] }));

    await TestBed.configureTestingModule({
      declarations: [SearchComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: MapService, useValue: mapService },
        { provide: LocationService, useValue: locationService },
        { provide: GoogleAnalyticsService, useValue: gaService },
        { provide: LocationSearchHistoryService, useValue: historyService },
      ],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(SearchComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows history only while the query is empty', () => {
    historySubject.next([historyEntry]);
    component.openDropdown();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="search-history-item"]'
      ).length
    ).toBe(1);

    component.searchTermCtrl.setValue('Manila');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="search-history-item"]'
      ).length
    ).toBe(0);
  });

  it('does not render a history section without valid entries', () => {
    component.openDropdown();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="search-history-item"]')
    ).toBeNull();
  });

  it('reopens history when the native search clear button empties the input', () => {
    historySubject.next([historyEntry]);
    component.searchTermCtrl.setValue('Manila');
    component.isDropdownOpen = false;
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector(
      'input[type="search"]'
    );

    input.value = '';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.isDropdownOpen).toBeTrue();
    expect(component.isSearchQueryEmpty).toBeTrue();
    expect(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="search-history-item"]'
      ).length
    ).toBe(1);
  });

  it('records a successfully retrieved Mapbox result', () => {
    const suggestion = {
      mapbox_id: historyEntry.mapboxId,
      name: historyEntry.name,
      full_address: historyEntry.address,
    };
    const fullPlace = {
      geometry: { type: 'Point', coordinates: historyEntry.coordinates },
      properties: {
        mapbox_id: historyEntry.mapboxId,
        name: historyEntry.name,
        full_address: historyEntry.address,
      },
    };
    mapService.retrievePlace.and.returnValue(of({ features: [fullPlace] }));
    spyOn(component.selectPlace, 'emit');

    component.pickPlace(suggestion);

    expect(historyService.record).toHaveBeenCalledWith({
      mapboxId: historyEntry.mapboxId,
      name: historyEntry.name,
      address: historyEntry.address,
      coordinates: historyEntry.coordinates,
    });
    expect(component.selectPlace.emit).toHaveBeenCalledWith(fullPlace);
  });

  it('selects and promotes history without another Mapbox request', () => {
    const selectedPlace = historyService.toSelectedPlace(historyEntry);
    historyService.toSelectedPlace.calls.reset();
    spyOn(component.selectPlace, 'emit');

    component.pickHistoryEntry(historyEntry);

    expect(historyService.record).toHaveBeenCalledWith({
      mapboxId: historyEntry.mapboxId,
      name: historyEntry.name,
      address: historyEntry.address,
      coordinates: historyEntry.coordinates,
    });
    expect(mapService.retrievePlace).not.toHaveBeenCalled();
    expect(component.selectPlace.emit).toHaveBeenCalledWith(selectedPlace);
  });

  it('removes history without selecting it', () => {
    const event = jasmine.createSpyObj<Event>('Event', [
      'preventDefault',
      'stopPropagation',
    ]);
    spyOn(component.selectPlace, 'emit');

    component.removeHistoryEntry(event, historyEntry.mapboxId);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
    expect(historyService.remove).toHaveBeenCalledWith(historyEntry.mapboxId);
    expect(component.selectPlace.emit).not.toHaveBeenCalled();
  });

  it('cancels stale autocomplete results when the query is cleared', fakeAsync(() => {
    const response = new Subject<any>();
    mapService.forwardGeocode.and.returnValue(response);
    component.openDropdown();

    component.searchTermCtrl.setValue('Manila');
    tick(300);
    expect(mapService.forwardGeocode).toHaveBeenCalledWith('Manila');

    component.searchTermCtrl.setValue('');
    response.next({ suggestions: [{ name: 'Stale result' }] });

    expect(component.places$.value).toEqual([]);
    expect(historyService.refresh).toHaveBeenCalled();
  }));

  describe('Search / Ask switch', () => {
    const query = (selector: string): HTMLElement =>
      fixture.nativeElement.querySelector(selector);

    it('is hidden unless askEnabled is set', () => {
      expect(query('[data-testid="search-mode-switch"]')).toBeNull();
      expect(query('button[type="submit"]')).not.toBeNull();

      component.setMode('ask');
      expect(component.mode).toBe('search');
    });

    it('starts in Search mode and switches to Ask', () => {
      component.askEnabled = true;
      spyOn(component.modeChange, 'emit');
      fixture.detectChanges();

      const searchButton = query('[data-testid="search-mode-button"]');
      const askButton = query('[data-testid="ask-mode-button"]');
      expect(searchButton.getAttribute('aria-pressed')).toBe('true');
      expect(askButton.getAttribute('aria-pressed')).toBe('false');
      expect(query('button[type="submit"]')).toBeNull();

      askButton.click();
      fixture.detectChanges();

      expect(component.mode).toBe('ask');
      expect(component.modeChange.emit).toHaveBeenCalledWith('ask');
      expect(askButton.getAttribute('aria-pressed')).toBe('true');
      expect(
        (query('input[type="search"]') as HTMLInputElement).placeholder
      ).toBe('Ask a question about hazards');
    });

    it('does not look up places in Ask mode', fakeAsync(() => {
      component.askEnabled = true;
      component.setMode('ask');
      fixture.detectChanges();

      component.searchTermCtrl.setValue('Is my location prone to flooding?');
      tick(300);
      fixture.detectChanges();

      expect(mapService.forwardGeocode).not.toHaveBeenCalled();
      expect(query('[data-testid="ask-katatagan-row"]')).not.toBeNull();
      expect(query('[data-testid="search-history-item"]')).toBeNull();
    }));

    it('asks the typed question on Enter', () => {
      component.askEnabled = true;
      component.setMode('ask');
      component.searchTermCtrl.setValue('  What hazards affect this area?  ');
      spyOn(component.ask, 'emit');
      const event = new KeyboardEvent('keydown', { code: 'Enter' });
      spyOn(event, 'preventDefault');

      component.keydownAction(event);

      expect(event.preventDefault).toHaveBeenCalled();
      expect(component.ask.emit).toHaveBeenCalledWith(
        'What hazards affect this area?'
      );
      expect(component.isDropdownOpen).toBeFalse();
    });

    it('does not ask an empty question', () => {
      component.askEnabled = true;
      component.setMode('ask');
      component.searchTermCtrl.setValue('   ');
      spyOn(component.ask, 'emit');

      component.submitQuestion();

      expect(component.ask.emit).not.toHaveBeenCalled();
    });

    it('asks a sample question from Search mode', () => {
      component.askEnabled = true;
      spyOn(component.ask, 'emit');

      component.askQuestion('Is my location prone to flooding?');

      expect(component.mode).toBe('ask');
      expect(component.searchTermCtrl.value).toBe(
        'Is my location prone to flooding?'
      );
      expect(component.ask.emit).toHaveBeenCalledWith(
        'Is my location prone to flooding?'
      );
    });

    it('looks up places again after switching back to Search', fakeAsync(() => {
      component.askEnabled = true;
      component.setMode('ask');
      component.searchTermCtrl.setValue('Marikina');
      tick(300);
      fixture.detectChanges();

      query('[data-testid="switch-to-search"]').click();
      tick(300);

      expect(component.mode).toBe('search');
      expect(mapService.forwardGeocode).toHaveBeenCalledWith('Marikina');
    }));
  });

  describe('Try asking', () => {
    const questions = [
      'Is my location prone to flooding?',
      'What hazards affect this area?',
      'How susceptible is this area to landslides or earthquakes?',
    ];
    const query = (selector: string): HTMLElement =>
      fixture.nativeElement.querySelector(selector);
    const askRows = (): string[] =>
      Array.from(
        fixture.nativeElement.querySelectorAll(
          '[data-testid="ask-katatagan-prompt"], [data-testid="ask-katatagan-row"], [data-testid="try-asking-row"]'
        ) as NodeListOf<HTMLElement>
      ).map((row) => row.dataset.testid);

    beforeEach(() => {
      component.askEnabled = true;
      component.askSuggestions = questions;
      fixture.detectChanges();
    });

    it('lists Ask Katatagan first, then one Try asking question, when Ask opens', () => {
      spyOn(Math, 'random').and.returnValue(0.5);

      query('[data-testid="ask-mode-button"]').click();
      fixture.detectChanges();

      expect(askRows()).toEqual(['ask-katatagan-prompt', 'try-asking-row']);
      expect(query('[data-testid="try-asking-row"]').textContent).toContain(
        questions[1]
      );

      component.searchTermCtrl.setValue('Is it safe to stay here?');
      fixture.detectChanges();

      expect(askRows()).toEqual(['ask-katatagan-row', 'try-asking-row']);
    });

    it('puts the cursor back in the box when the empty Ask Katatagan row is clicked', () => {
      component.setMode('ask');
      fixture.detectChanges();
      const input = query('input[type="search"]');
      input.blur();

      query('[data-testid="ask-katatagan-prompt"]').click();

      expect(document.activeElement).toBe(input);
    });

    it('picks the question at random each time the Ask list opens', () => {
      const random = spyOn(Math, 'random').and.returnValues(0, 0.9);

      component.setMode('ask');
      fixture.detectChanges();
      expect(query('[data-testid="try-asking-row"]').textContent).toContain(
        questions[0]
      );

      component.isDropdownOpen = false;
      component.openDropdown();
      fixture.detectChanges();
      expect(query('[data-testid="try-asking-row"]').textContent).toContain(
        questions[2]
      );
      expect(random).toHaveBeenCalledTimes(2);
    });

    it('keeps the question while typing, but never suggests the typed question', () => {
      const random = spyOn(Math, 'random').and.returnValue(0);
      component.setMode('ask');
      const input = query('input[type="search"]') as HTMLInputElement;

      input.value = 'Is my';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(random).toHaveBeenCalledTimes(1);
      expect(component.askSuggestion).toBe(questions[0]);

      input.value = '  is my location prone to FLOODING?  ';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(component.askSuggestion).toBe(questions[1]);
      expect(query('[data-testid="try-asking-row"]').textContent).toContain(
        questions[1]
      );
    });

    it('asks the Try asking question when clicked', () => {
      spyOn(Math, 'random').and.returnValue(0.5);
      spyOn(component.ask, 'emit');
      component.setMode('ask');
      fixture.detectChanges();

      query('[data-testid="try-asking-row"]').click();

      expect(component.searchTermCtrl.value).toBe(questions[1]);
      expect(component.ask.emit).toHaveBeenCalledOnceWith(questions[1]);
      expect(component.isDropdownOpen).toBeFalse();
    });

    it('reaches Try asking with the arrow keys, and asks it on Enter', () => {
      spyOn(Math, 'random').and.returnValue(0);
      spyOn(component.ask, 'emit');
      component.setMode('ask');
      component.searchTermCtrl.setValue('Is it safe to stay here?');
      fixture.detectChanges();
      const input = query('input[type="search"]');

      input.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown' }));
      input.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown' }));
      const row = query('[data-testid="try-asking-row"]');
      expect(document.activeElement).toBe(row);

      const enter = new KeyboardEvent('keydown', {
        code: 'Enter',
        cancelable: true,
      });
      row.dispatchEvent(enter);

      expect(enter.defaultPrevented).toBeTrue();
      expect(component.ask.emit).toHaveBeenCalledOnceWith(questions[0]);
    });

    it('has no Try asking row without sample questions', () => {
      component.askSuggestions = [];
      component.setMode('ask');
      fixture.detectChanges();

      expect(askRows()).toEqual(['ask-katatagan-prompt']);
    });
  });
});
