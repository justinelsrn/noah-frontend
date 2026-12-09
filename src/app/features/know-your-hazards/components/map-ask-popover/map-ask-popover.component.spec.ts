import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { KatataganService } from '@core/services/katatagan.service';
import { MapService } from '@core/services/map.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { BehaviorSubject } from 'rxjs';

import {
  MapAskEvent,
  MapAskPopoverComponent,
} from './map-ask-popover.component';

describe('MapAskPopoverComponent', () => {
  let component: MapAskPopoverComponent;
  let fixture: ComponentFixture<MapAskPopoverComponent>;
  let katataganService: jasmine.SpyObj<KatataganService>;
  let kyhService: jasmine.SpyObj<KyhService>;
  let mapService: jasmine.SpyObj<MapService>;
  let pinName: BehaviorSubject<string>;
  let asked: MapAskEvent[];
  let address: { resolve: (value: string) => void; reject: () => void };

  const spot = { lat: 14.65704, lng: 121.07214 };
  const pin = { lat: 14.6551, lng: 121.0687 };
  const agoncillo = 'F. Agoncillo Street, U.P. Campus, Quezon City';
  const question = 'Is this spot prone to flooding?';

  const el = (testId: string): HTMLElement =>
    fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  const placeLine = () => el('map-ask-place').textContent.trim();
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (text: string) => {
    const input = el('map-ask-question') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    pinName = new BehaviorSubject('Magsaysay Ave, U.P. Campus, Quezon City');
    katataganService = jasmine.createSpyObj<KatataganService>(
      'KatataganService',
      ['send']
    );
    kyhService = jasmine.createSpyObj<KyhService>(
      'KyhService',
      ['setCenter', 'setCurrentCoords', 'setCurrentLocation'],
      { currentLocation$: pinName.asObservable() }
    );
    mapService = jasmine.createSpyObj<MapService>('MapService', [
      'addressAt',
      'showAddress',
    ]);
    mapService.addressAt.and.callFake(
      () =>
        new Promise<string>(
          (resolve, reject) => (address = { resolve, reject: () => reject() })
        )
    );

    await TestBed.configureTestingModule({
      declarations: [MapAskPopoverComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: KatataganService, useValue: katataganService },
        { provide: KyhService, useValue: kyhService },
        { provide: MapService, useValue: mapService },
      ],
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(MapAskPopoverComponent);
    component = fixture.componentInstance;
    asked = [];
    component.asked.subscribe((event) => asked.push(event));
    fixture.detectChanges();
  });

  it('is a labelled dialog whose question box has a label', () => {
    const dialog = el('map-ask-popover');
    const input = el('map-ask-question');

    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-label')).toBe(
      'Ask Katatagan about this spot'
    );
    expect(
      fixture.nativeElement.querySelector(`label[for="${input.id}"]`)
    ).not.toBeNull();
  });

  it('names the spot: "Finding this place…", then its address', async () => {
    component.showSpot(spot);
    fixture.detectChanges();

    expect(mapService.addressAt).toHaveBeenCalledWith(spot.lat, spot.lng);
    expect(placeLine()).toBe('Finding this place…');

    address.resolve(agoncillo);
    await settle();

    expect(placeLine()).toBe(agoncillo);
    expect(el('map-ask-at-pin')).toBeNull();
  });

  it('names the spot by its coordinates when it has no address', async () => {
    spyOn(console, 'error');
    component.showSpot(spot);
    address.reject();
    await settle();

    expect(placeLine()).toBe('14.65704, 121.07214');
  });

  it("uses the pin's own name on the pin, without a lookup", () => {
    component.showSpot(pin, true);
    fixture.detectChanges();

    expect(mapService.addressAt).not.toHaveBeenCalled();
    expect(el('map-ask-at-pin').textContent.trim()).toBe('At the pin');
    expect(placeLine()).toBe('Magsaysay Ave, U.P. Campus, Quezon City');
  });

  it("looks up the pin's address when the pin has no name yet", async () => {
    pinName.next('');
    component.showSpot(pin, true);
    address.resolve('Magsaysay Avenue, U.P. Campus, Quezon City');
    await settle();

    expect(mapService.addressAt).toHaveBeenCalledWith(pin.lat, pin.lng);
    expect(el('map-ask-at-pin')).not.toBeNull();
    expect(placeLine()).toBe('Magsaysay Avenue, U.P. Campus, Quezon City');
  });

  it('drops a late address for a spot it has moved away from', async () => {
    component.showSpot({ lat: 14.6, lng: 121.1 });
    const earlier = address;
    component.showSpot(spot);
    const latest = address;

    latest.resolve(agoncillo);
    earlier.resolve('Somewhere else');
    await settle();

    expect(placeLine()).toBe(agoncillo);
  });

  it('turns Ask on only once a question is typed', () => {
    component.showSpot(spot);
    fixture.detectChanges();
    const submit = el('map-ask-submit') as HTMLButtonElement;
    expect(submit.disabled).toBeTrue();

    type('   ');
    expect(submit.disabled).toBeTrue();

    type(question);
    expect(submit.disabled).toBeFalse();
  });

  it('moves the pin and the map to the spot, then asks there', async () => {
    component.showSpot(spot);
    address.resolve(agoncillo);
    await settle();
    type(`  ${question}  `);

    el('map-ask-submit').click();
    await settle();

    const place = { ...spot, label: agoncillo };
    expect(mapService.showAddress).toHaveBeenCalledWith(agoncillo);
    expect(kyhService.setCurrentLocation).toHaveBeenCalledWith(agoncillo);
    expect(kyhService.setCenter).toHaveBeenCalledWith(spot);
    // As a place search does: the map flies to the new pin.
    expect(kyhService.setCurrentCoords).toHaveBeenCalledWith(spot);
    expect(katataganService.send).toHaveBeenCalledOnceWith(question, place);
    expect(asked).toEqual([{ place, movedPin: true }]);
  });

  it('waits for the address before asking, and shows that it is asking', async () => {
    component.showSpot(spot);
    type(question);

    el('map-ask-submit').click();
    fixture.detectChanges();

    expect(el('map-ask-submit').textContent.trim()).toBe('Asking…');
    expect((el('map-ask-submit') as HTMLButtonElement).disabled).toBeTrue();
    expect(katataganService.send).not.toHaveBeenCalled();

    address.resolve(agoncillo);
    await settle();

    expect(katataganService.send).toHaveBeenCalledOnceWith(question, {
      ...spot,
      label: agoncillo,
    });
  });

  it('asks about a spot with no address by its coordinates', async () => {
    spyOn(console, 'error');
    component.showSpot(spot);
    address.reject();
    await settle();
    type(question);

    await component.ask();

    expect(mapService.showAddress).not.toHaveBeenCalled();
    expect(kyhService.setCurrentLocation).toHaveBeenCalledWith(
      '14.65704, 121.07214'
    );
    expect(katataganService.send).toHaveBeenCalledOnceWith(question, {
      ...spot,
      label: undefined,
    });
  });

  it('asks about the pin without moving it or the map', async () => {
    component.showSpot(pin, true);
    type(question);

    await component.ask();

    const place = { ...pin, label: 'Magsaysay Ave, U.P. Campus, Quezon City' };
    expect(kyhService.setCenter).not.toHaveBeenCalled();
    expect(kyhService.setCurrentCoords).not.toHaveBeenCalled();
    expect(kyhService.setCurrentLocation).not.toHaveBeenCalled();
    expect(katataganService.send).toHaveBeenCalledOnceWith(question, place);
    expect(asked).toEqual([{ place, movedPin: false }]);
  });

  it('drops the question if the popover closes while it waits', async () => {
    component.showSpot(spot);
    type(question);
    const asking = component.ask();

    component.reset();
    address.resolve(agoncillo);
    await asking;

    expect(katataganService.send).not.toHaveBeenCalled();
    expect(kyhService.setCenter).not.toHaveBeenCalled();
    expect(kyhService.setCurrentCoords).not.toHaveBeenCalled();
    expect(asked).toEqual([]);
  });

  it('keeps the question when it moves to another spot, and forgets it on reset', () => {
    component.showSpot(spot);
    type(question);

    component.showSpot({ lat: 14.6, lng: 121.1 });
    expect(component.questionCtrl.value).toBe(question);

    component.reset();
    expect(component.questionCtrl.value).toBe('');
    expect(component.point).toBeNull();
  });

  it('asks to close on Escape and on the close button', () => {
    let closes = 0;
    component.closed.subscribe(() => closes++);
    component.showSpot(spot);
    fixture.detectChanges();

    el('map-ask-question').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    );
    el('map-ask-close').click();

    expect(closes).toBe(2);
  });
});
