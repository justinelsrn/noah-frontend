import { ComponentFixture, TestBed } from '@angular/core/testing';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { GoogleAnalyticsService } from 'ngx-google-analytics';
import { of } from 'rxjs';

import { CriticalFacilitiesKyhComponent } from './critical-facilities-kyh.component';

describe('CriticalFacilitiesKyhComponent', () => {
  let component: CriticalFacilitiesKyhComponent;
  let fixture: ComponentFixture<CriticalFacilitiesKyhComponent>;

  const feature = (name: string, layer: string, distance: number) => ({
    geometry: { coordinates: [121, 14] },
    properties: { name, tilequery: { layer, distance } },
  });
  const rows = (): string[] =>
    Array.from(
      fixture.nativeElement.querySelectorAll('div.text-sm.font-bold')
    ).map((row: HTMLElement) => row.textContent.trim());
  const filterButtons = (): HTMLElement[] =>
    Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="facility-filter"]')
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CriticalFacilitiesKyhComponent],
      providers: [
        {
          provide: KyhService,
          useValue: {
            currentLocation$: of(''),
            criticalFacilities$: of({
              features: [
                feature('Health Centre', 'hospitals', 240),
                feature('Police Post', 'police_station', 830),
              ],
            }),
          },
        },
        { provide: GoogleAnalyticsService, useValue: { event: () => {} } },
      ],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(CriticalFacilitiesKyhComponent);
    component = fixture.componentInstance;
  });

  it('lists every facility, without filters, by default', () => {
    fixture.detectChanges();

    expect(rows()).toEqual(['Health Centre', 'Police Post']);
    expect(filterButtons().length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain(
      'Critical Facilities Near You'
    );
  });

  it('filters by type when filters are shown', () => {
    component.showFilters = true;
    fixture.detectChanges();

    const police = filterButtons().find(
      (button) => button.textContent.trim() === 'Police'
    );
    police.click();
    fixture.detectChanges();

    expect(rows()).toEqual(['Police Post']);
    expect(police.getAttribute('aria-pressed')).toBe('true');
  });

  it('says so when no facility of a type is nearby', () => {
    component.showFilters = true;
    component.activeFilter = 'school';
    fixture.detectChanges();

    expect(rows()).toEqual([]);
    expect(
      fixture.nativeElement.querySelector('[data-testid="no-facilities"]')
    ).not.toBeNull();
  });
});
