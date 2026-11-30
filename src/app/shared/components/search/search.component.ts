import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  QueryList,
  ViewChild,
  ViewChildren,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import {
  LocationSearchHistoryEntry,
  LocationSearchHistoryService,
  NewLocationSearchHistoryEntry,
} from '@core/services/location-search-history.service';
import { MapService } from '@core/services/map.service';
import { BehaviorSubject, Observable, of, timer } from 'rxjs';
import {
  catchError,
  distinctUntilChanged,
  finalize,
  map,
  switchMap,
} from 'rxjs/operators';

import { LocationService } from '@core/services/location.service';
import { GoogleAnalyticsService } from 'ngx-google-analytics';

export type SearchMode = 'search' | 'ask';

@Component({
  standalone: false,
  selector: 'noah-search',
  templateUrl: './search.component.html',
  styleUrls: ['./search.component.scss'],
})
export class SearchComponent implements OnInit {
  @Input() searchTerm: string;
  /** Shows the Search / Ask switch. Off by default, so other pages are unchanged. */
  @Input() askEnabled = false;
  /** Sample questions for the "Try asking" row of the Ask list. */
  @Input() askSuggestions: string[] = [];
  @Output() selectPlace: EventEmitter<any> = new EventEmitter();
  /** Emits the question when the user asks Katatagan. */
  @Output() ask: EventEmitter<string> = new EventEmitter();
  @Output() modeChange: EventEmitter<SearchMode> = new EventEmitter();
  mode: SearchMode = 'search';
  searchTermCtrl: FormControl;
  places$: BehaviorSubject<any[]>;
  history$: Observable<LocationSearchHistoryEntry[]>;

  isDropdownOpen = false;
  loading = false;
  address: string;
  focusedRowIdx: number = -1;
  /** Where "Try asking" starts in askSuggestions; picked when the Ask list opens. */
  private suggestionStart = 0;

  @ViewChildren('locationOptions') locationOptions: QueryList<ElementRef>;
  @ViewChild('searchInput') searchInput: ElementRef<HTMLInputElement>;

  constructor(
    private gaService: GoogleAnalyticsService,
    private mapService: MapService,
    private locationService: LocationService,
    private locationSearchHistoryService: LocationSearchHistoryService
  ) {}

  ngOnInit(): void {
    this.searchTermCtrl = new FormControl(this.searchTerm);
    this.places$ = new BehaviorSubject([]);
    this.history$ = this.locationSearchHistoryService.history$;

    this.searchTermCtrl.valueChanges
      .pipe(
        map((searchText) => ({
          searchText: this.normalizeSearchText(searchText),
          mode: this.mode,
        })),
        distinctUntilChanged(
          (a, b) => a.searchText === b.searchText && a.mode === b.mode
        ),
        switchMap(({ searchText, mode }) => {
          if (mode === 'ask') {
            // Questions go to Katatagan, so no place lookup is needed.
            this.loading = false;
            return of([]);
          }

          if (!searchText) {
            this.loading = false;
            this.places$.next([]);
            this.locationSearchHistoryService.refresh();
            return of([]);
          }

          const coordinates = this.parseCoordinates(searchText);
          if (coordinates) {
            this.loading = false;
            return of([this.createCoordinatePlace(coordinates)]);
          }

          this.places$.next([]);
          return timer(300).pipe(
            switchMap(() => {
              if (!this.isDropdownOpen) {
                return of([]);
              }

              this.loading = true;
              return this.mapService.forwardGeocode(searchText).pipe(
                map((value: any) => value?.suggestions || []),
                catchError((error) => {
                  console.error({ error });
                  return of([]);
                }),
                finalize(() => (this.loading = false))
              );
            })
          );
        })
      )
      .subscribe((places: any[]) => {
        this.places$.next(places);
      });

    this.mapService.address$.subscribe((address) => {
      this.address = address; // Update address in real-time
      this.searchTermCtrl.setValue(address);
    });
  }

  get isAskMode(): boolean {
    return this.askEnabled && this.mode === 'ask';
  }

  get placeholder(): string {
    if (!this.askEnabled) {
      return 'Search Location';
    }

    return this.isAskMode ? 'Ask a question about hazards' : 'Search a place';
  }

  get isSearchQueryEmpty(): boolean {
    return !this.normalizeSearchText(this.searchTermCtrl?.value);
  }

  /**
   * The question in the "Try asking" row: the one picked when the Ask list
   * opened, or the next one if the user has already typed that question.
   */
  get askSuggestion(): string | null {
    const suggestions = this.askSuggestions || [];
    const typed = this.normalizeSearchText(
      this.searchTermCtrl?.value
    ).toLowerCase();

    for (let offset = 0; offset < suggestions.length; offset++) {
      const suggestion =
        suggestions[(this.suggestionStart + offset) % suggestions.length];
      if (this.normalizeSearchText(suggestion).toLowerCase() !== typed) {
        return suggestion;
      }
    }

    return null;
  }

  openDropdown(): void {
    if (!this.isDropdownOpen && this.isAskMode) {
      this.pickAskSuggestion();
    }

    this.isDropdownOpen = true;
    this.focusedRowIdx = -1;

    if (this.isSearchQueryEmpty) {
      this.locationSearchHistoryService.refresh();
    }
  }

  setMode(mode: SearchMode, focusInput = true): void {
    if (!this.askEnabled || this.mode === mode) {
      return;
    }

    this.mode = mode;
    this.focusedRowIdx = -1;
    this.places$.next([]);
    if (mode === 'ask') {
      // The Ask list is opening, so pick a new "Try asking" question.
      this.pickAskSuggestion();
    }
    // Re-run the pipeline so suggestions match the new mode.
    this.searchTermCtrl.setValue(this.searchTermCtrl.value);
    this.modeChange.emit(mode);

    if (focusInput) {
      this.isDropdownOpen = true;
      this.searchInput?.nativeElement.focus();
    }
  }

  /** Switches to Ask mode and asks the given question, e.g. the "Try asking" one. */
  askQuestion(question: string): void {
    if (!this.askEnabled) {
      return;
    }

    this.setMode('ask', false);
    this.searchTermCtrl.setValue(question);
    this.submitQuestion();
  }

  submitQuestion(): void {
    const question = this.normalizeSearchText(this.searchTermCtrl?.value);
    if (!this.isAskMode || !question) {
      return;
    }

    this.gaService.event('ask_question', 'search_box');
    this.isDropdownOpen = false;
    this.focusedRowIdx = -1;
    this.ask.emit(question);
  }

  // TO DO: add type for place
  keydownAction(
    e: KeyboardEvent,
    eventType?:
      | 'get-location'
      | 'select-option'
      | 'select-history'
      | 'ask'
      | 'try-asking'
      | 'switch-to-search',
    place?: any
  ): void {
    try {
      if (e.code === 'Enter' && !eventType && this.isAskMode) {
        e.preventDefault();
        this.submitQuestion();
        return;
      }

      if (e.code === 'Enter' && !eventType) {
        const coordinates = this.parseCoordinates(
          this.normalizeSearchText(this.searchTermCtrl?.value)
        );

        if (coordinates) {
          e.preventDefault();
          this.pickPlace(this.createCoordinatePlace(coordinates));
        }

        return;
      }

      const locationOptionsCount = this.locationOptions.length;
      const locationOptionsArray = this.locationOptions.toArray();

      if (!locationOptionsCount) {
        return;
      }

      switch (e.code) {
        case 'ArrowUp':
          this.focusedRowIdx =
            this.focusedRowIdx <= 0
              ? locationOptionsCount - 1
              : this.focusedRowIdx - 1;

          locationOptionsArray[this.focusedRowIdx].nativeElement.focus();
          e.preventDefault();
          break;
        case 'ArrowDown':
          this.focusedRowIdx = (this.focusedRowIdx + 1) % locationOptionsCount;
          locationOptionsArray[this.focusedRowIdx].nativeElement.focus();
          e.preventDefault();
          break;
        case 'Enter':
          this.focusedRowIdx = -1;

          if (eventType === 'get-location') {
            this.userFixedLocation();
          }

          if (eventType === 'select-option') {
            this.pickPlace(place);
          }

          if (eventType === 'select-history') {
            this.pickHistoryEntry(place);
          }

          if (eventType === 'ask') {
            this.submitQuestion();
          }

          if (eventType === 'try-asking') {
            e.preventDefault();
            this.askQuestion(place);
          }

          if (eventType === 'switch-to-search') {
            e.preventDefault();
            this.setMode('search');
          }

          return;
      }
    } catch (error) {
      console.error({ error });
    }
  }

  async userFixedLocation() {
    if (this.loading) {
      return;
    }

    try {
      this.loading = true;
      const coords: { lat: number; lng: number } =
        await this.locationService.getCurrentLocation();

      const userPlaceName = await this.mapService.reverseGeocode(
        coords.lat,
        coords.lng
      );

      const selectedPlace = {
        text: userPlaceName,
        center: [coords.lng, coords.lat],
      };

      this.gaService.event('select_location', 'geolocation');
      this.searchTermCtrl.setValue(userPlaceName);
      this.selectPlace.emit(selectedPlace);
    } catch (error) {
      console.error({ error });
      alert('Unable to find your location');
    } finally {
      this.loading = false;
      this.isDropdownOpen = false;
    }
  }

  pickPlace(place: any) {
    this.gaService.event('select_location', 'dropdown_option');

    this.isDropdownOpen = false;
    this.searchTermCtrl.setValue(place.name || place.text || place.place_name);

    if (place.isCoordinateSearch) {
      this.selectPlace.emit(place);
      return;
    }

    this.mapService.retrievePlace(place.mapbox_id).subscribe((result: any) => {
      // check both possible response shapes
      const fullPlace = result?.features?.[0] || result?.feature || null;

      if (fullPlace) {
        const historyEntry = this.createHistoryEntry(place, fullPlace);
        if (historyEntry) {
          this.locationSearchHistoryService.record(historyEntry);
        }
        this.selectPlace.emit(fullPlace);
      } else {
        console.warn(
          'No features returned from retrieve, falling back:',
          place
        );
        this.selectPlace.emit(place);
      }
    });
  }

  pickHistoryEntry(entry: LocationSearchHistoryEntry): void {
    this.gaService.event('select_location', 'search_history');
    this.isDropdownOpen = false;
    this.searchTermCtrl.setValue(entry.name);
    this.locationSearchHistoryService.record({
      mapboxId: entry.mapboxId,
      name: entry.name,
      address: entry.address,
      coordinates: entry.coordinates,
    });
    this.selectPlace.emit(
      this.locationSearchHistoryService.toSelectedPlace(entry)
    );
  }

  removeHistoryEntry(event: Event, mapboxId: string): void {
    event.preventDefault();
    event.stopPropagation();
    this.locationSearchHistoryService.remove(mapboxId);
  }

  private createHistoryEntry(
    suggestion: any,
    fullPlace: any
  ): NewLocationSearchHistoryEntry | null {
    const coordinates = fullPlace?.center || fullPlace?.geometry?.coordinates;
    const mapboxId =
      fullPlace?.properties?.mapbox_id ||
      fullPlace?.mapbox_id ||
      suggestion?.mapbox_id;
    const name =
      fullPlace?.properties?.name ||
      fullPlace?.text ||
      fullPlace?.place_name ||
      suggestion?.name ||
      suggestion?.text;
    const address =
      fullPlace?.properties?.full_address ||
      fullPlace?.properties?.place_formatted ||
      fullPlace?.place_name ||
      suggestion?.full_address ||
      suggestion?.place_formatted ||
      suggestion?.place_name ||
      '';

    if (
      !mapboxId ||
      !name ||
      !Array.isArray(coordinates) ||
      coordinates.length !== 2
    ) {
      return null;
    }

    return {
      mapboxId,
      name,
      address,
      coordinates: [coordinates[0], coordinates[1]],
    };
  }

  /** Picks the "Try asking" question at random. */
  private pickAskSuggestion(): void {
    const count = this.askSuggestions?.length || 0;
    this.suggestionStart = Math.floor(Math.random() * count);
  }

  private normalizeSearchText(searchText: unknown): string {
    return typeof searchText === 'string' ? searchText.trim() : '';
  }

  private parseCoordinates(
    searchText: string
  ): { lat: number; lng: number } | null {
    const match = searchText.match(
      /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/
    );

    if (!match) {
      return null;
    }

    const lng = Number(match[1]);
    const lat = Number(match[2]);

    if (Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
      return { lat, lng };
    }

    return null;
  }

  private createCoordinatePlace(coordinates: { lat: number; lng: number }) {
    const text = `${coordinates.lng}, ${coordinates.lat}`;

    return {
      name: text,
      text,
      place_name: 'Coordinates',
      center: [coordinates.lng, coordinates.lat],
      geometry: {
        type: 'Point',
        coordinates: [coordinates.lng, coordinates.lat],
      },
      isCoordinateSearch: true,
    };
  }
}
