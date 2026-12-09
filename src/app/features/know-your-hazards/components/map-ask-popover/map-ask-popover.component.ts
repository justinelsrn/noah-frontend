import {
  Component,
  ElementRef,
  EventEmitter,
  OnDestroy,
  OnInit,
  Output,
  ViewChild,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import {
  KatataganPlace,
  KatataganService,
} from '@core/services/katatagan.service';
import { MapService } from '@core/services/map.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { Subscription } from 'rxjs';

/** What the map hears once a question from the popover has been sent. */
export type MapAskEvent = {
  /** The spot the question was about. */
  place: KatataganPlace;
  /** True when asking moved the pin to the spot. */
  movedPin: boolean;
};

/**
 * The Ask popover of the Know Your Hazards map: a question box for the spot
 * the user clicked, or pointed at when pressing ?. The map places it on the
 * spot with a Mapbox popup; this component names the spot and asks.
 *
 * Asking moves the pin to the spot, as a place search does: the map flies
 * there, and the sidebar's hazard levels, the answer's place tag and "Ask
 * again here" all follow it.
 */
@Component({
  standalone: false,
  selector: 'noah-map-ask-popover',
  templateUrl: './map-ask-popover.component.html',
})
export class MapAskPopoverComponent implements OnInit, OnDestroy {
  /** Asks the map to close the popover. */
  @Output() closed = new EventEmitter<void>();
  /** Fires once the question has been sent. */
  @Output() asked = new EventEmitter<MapAskEvent>();

  @ViewChild('questionInput', { static: true })
  questionInput: ElementRef<HTMLInputElement>;

  questionCtrl = new FormControl('');
  /** The spot the question is about. `null` while the popover is closed. */
  point: { lat: number; lng: number } | null = null;
  /** The spot's name: its address, the pin's name or its coordinates. */
  placeName = '';
  /** True while the spot's address is being looked up. */
  findingPlace = false;
  /** True when the spot is the pin's own point. */
  atPin = false;
  /** True while a question waits for the spot's address. */
  asking = false;

  private address: Promise<string | null> = Promise.resolve(null);
  /** Changes with every spot, so a late address for an old spot is dropped. */
  private spotId = 0;
  private pinName = '';
  private pinNameSub?: Subscription;

  constructor(
    public host: ElementRef<HTMLElement>,
    private katataganService: KatataganService,
    private kyhService: KyhService,
    private mapService: MapService
  ) {}

  ngOnInit(): void {
    this.pinNameSub = this.kyhService.currentLocation$.subscribe(
      (name) => (this.pinName = name || '')
    );
  }

  ngOnDestroy(): void {
    this.pinNameSub?.unsubscribe();
  }

  get canAsk(): boolean {
    return !this.asking && !!(this.questionCtrl.value || '').trim();
  }

  /**
   * Points the popover at a spot and looks up its address. The pin's own
   * point uses the pin's name, when it has one. What was typed stays, so a
   * question can follow the popover to another spot.
   */
  showSpot(point: { lat: number; lng: number }, atPin = false): void {
    const spotId = ++this.spotId;
    const spot = { lat: point.lat, lng: point.lng };
    this.point = spot;
    this.atPin = atPin;

    if (atPin && this.pinName) {
      this.findingPlace = false;
      this.placeName = this.pinName;
      this.address = Promise.resolve(this.pinName);
      return;
    }

    this.findingPlace = true;
    this.placeName = '';
    this.address = this.mapService
      .addressAt(spot.lat, spot.lng)
      .catch((error) => {
        console.error({ error });
        return null;
      });
    this.address.then((address) => {
      if (spotId === this.spotId) {
        this.findingPlace = false;
        this.placeName = address || coordsText(spot);
      }
    });
  }

  focus(): void {
    this.questionInput.nativeElement.focus();
  }

  /** Forgets the spot and the question, as the popover closes. */
  reset(): void {
    this.spotId++;
    this.point = null;
    this.placeName = '';
    this.findingPlace = false;
    this.atPin = false;
    this.asking = false;
    this.questionCtrl.setValue('');
  }

  /**
   * Asks about the spot. It waits for the address if it is still loading,
   * moves the pin to the spot and the map with it, as a place search does,
   * then sends the question. Asking about the pin itself moves neither.
   */
  async ask(): Promise<void> {
    const question = (this.questionCtrl.value || '').trim();
    const point = this.point;
    if (!question || this.asking || !point) {
      return;
    }

    this.asking = true;
    const spotId = this.spotId;
    const address = await this.address;
    // The popover closed while it waited: drop the question.
    if (spotId !== this.spotId) {
      return;
    }

    const place: KatataganPlace = { ...point, label: address || undefined };
    const movedPin = !this.atPin;
    if (movedPin) {
      if (address) {
        this.mapService.showAddress(address);
      }
      this.kyhService.setCurrentLocation(address || coordsText(point));
      this.kyhService.setCenter(point);
      // The map flies to the new pin, as it does after a place search.
      this.kyhService.setCurrentCoords(point);
    }

    this.katataganService.send(question, place);
    this.asking = false;
    this.asked.emit({ place, movedPin });
  }
}

function coordsText({ lat, lng }: { lat: number; lng: number }): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
