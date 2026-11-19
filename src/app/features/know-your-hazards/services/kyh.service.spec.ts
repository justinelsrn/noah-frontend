import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { HazardExposureLevel } from '../store/kyh.store';
import { HazardsService } from './hazards.service';

import { KyhService } from './kyh.service';

describe('KyhService', () => {
  let service: KyhService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(KyhService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('keeps hazard levels with the point they were loaded for', async () => {
    const levels: HazardExposureLevel = {
      flood: 'medium',
      landslide: 'little to none',
      'storm-surge': 'little to none',
    };
    spyOn(TestBed.inject(HazardsService), 'assess').and.returnValue(of(levels));
    const pin = { lat: 14.6551, lng: 121.0687 };

    service.setCenter(pin);
    await new Promise((resolve) => setTimeout(resolve));

    expect(service.center).toEqual(pin);
    expect(service.levelsAt({ lat: 14.6551, lng: 121.0687 })).toEqual(levels);
    expect(service.levelsAt({ lat: 14.6542, lng: 121.0646 })).toBeUndefined();
  });
});
