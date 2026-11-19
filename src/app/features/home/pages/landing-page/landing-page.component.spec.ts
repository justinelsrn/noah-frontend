import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { KatataganService } from '@core/services/katatagan.service';
import { LocationService } from '@core/services/location.service';
import { MapService } from '@core/services/map.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { WeatherUpdatesService } from '@features/weather-updates/services/weather-updates.service';

import { LandingPageComponent } from './landing-page.component';

describe('LandingPageComponent', () => {
  let component: LandingPageComponent;
  let fixture: ComponentFixture<LandingPageComponent>;
  let katataganService: jasmine.SpyObj<KatataganService>;
  let router: jasmine.SpyObj<Router>;
  let kyhService: jasmine.SpyObj<KyhService>;
  let locationService: jasmine.SpyObj<LocationService>;
  let mapService: jasmine.SpyObj<MapService>;

  const coords = { lat: 14.65, lng: 121.07 };
  const place = { ...coords, label: 'Quezon City' };

  const question = 'Is my location prone to flooding?';
  beforeEach(async () => {
    katataganService = jasmine.createSpyObj<KatataganService>(
      'KatataganService',
      ['send']
    );
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    kyhService = jasmine.createSpyObj<KyhService>('KyhService', [
      'setCurrentLocation',
      'setCenter',
      'setCurrentCoords',
    ]);
    locationService = jasmine.createSpyObj<LocationService>('LocationService', [
      'getCurrentLocation',
    ]);
    locationService.getCurrentLocation.and.resolveTo(coords);
    mapService = jasmine.createSpyObj<MapService>('MapService', [
      'reverseGeocode',
    ]);
    mapService.reverseGeocode.and.resolveTo(place.label);

    await TestBed.configureTestingModule({
      declarations: [LandingPageComponent],
      providers: [
        { provide: KatataganService, useValue: katataganService },
        { provide: KyhService, useValue: kyhService },
        { provide: LocationService, useValue: locationService },
        { provide: MapService, useValue: mapService },
        { provide: Router, useValue: router },
        { provide: WeatherUpdatesService, useValue: {} },
      ],
      // The page's child components have their own tests.
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(LandingPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('lists the sample questions under "Try asking"', () => {
    const chips: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="sample-question"]')
    );

    expect(chips.map((chip) => chip.textContent.trim())).toEqual(
      component.sampleQuestions
    );
  });

  it('asks for the location, then opens the Ask Katatagan tab there', async () => {
    await component.askKatatagan(question);

    expect(locationService.getCurrentLocation).toHaveBeenCalled();
    expect(kyhService.setCurrentLocation).toHaveBeenCalledWith(place.label);
    expect(kyhService.setCenter).toHaveBeenCalledWith(coords);
    expect(kyhService.setCurrentCoords).toHaveBeenCalledWith(coords);
    expect(katataganService.send).toHaveBeenCalledWith(question, place);
    expect(router.navigate).toHaveBeenCalledWith(['know-your-hazards'], {
      queryParams: { tab: 'ask' },
    });
  });

  it('does not ask or redirect when the user declines to share location', async () => {
    spyOn(console, 'error');
    spyOn(window, 'alert');
    locationService.getCurrentLocation.and.rejectWith({ code: 1 });

    await component.askKatatagan(question);

    expect(window.alert).toHaveBeenCalledWith('Unable to find your location');
    expect(router.navigate).not.toHaveBeenCalled();
    expect(katataganService.send).not.toHaveBeenCalled();
    expect(kyhService.setCenter).not.toHaveBeenCalled();
    expect(component.locating).toBeFalse();
  });

  it('does not redirect when the place name cannot be found', async () => {
    spyOn(console, 'error');
    spyOn(window, 'alert');
    mapService.reverseGeocode.and.rejectWith(new Error('offline'));

    await component.askKatatagan(question);

    expect(window.alert).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(katataganService.send).not.toHaveBeenCalled();
  });

  it('disables the chips while waiting for the location, and adds nothing to the page', async () => {
    let allow: (value: { lat: number; lng: number }) => void;
    locationService.getCurrentLocation.and.returnValue(
      new Promise((resolve) => (allow = resolve))
    );
    const chip: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="sample-question"]'
    );

    const asking = component.askKatatagan(question);
    fixture.detectChanges();
    expect(chip.disabled).toBeTrue();
    expect(
      fixture.nativeElement.querySelector('[data-testid="ask-result"]')
    ).toBeNull();

    // A second request while waiting does nothing.
    await component.askKatatagan('Another question?');
    expect(locationService.getCurrentLocation).toHaveBeenCalledTimes(1);

    allow(coords);
    await asking;
    fixture.detectChanges();
    expect(chip.disabled).toBeFalse();
    expect(katataganService.send).toHaveBeenCalledOnceWith(question, place);
  });
});
