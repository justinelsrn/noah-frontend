import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { KatataganService, samePlace } from '@core/services/katatagan.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { PH_DEFAULT_CENTER } from '@features/know-your-hazards/store/kyh.store';
import { combineLatest, Observable, Subscription } from 'rxjs';
import {
  debounceTime,
  distinctUntilChanged,
  map,
  skipWhile,
} from 'rxjs/operators';

export type SidebarTab = 'ask' | 'nearby' | 'about';

@Component({
  standalone: false,
  selector: 'noah-base',
  templateUrl: './base.component.html',
  styleUrls: ['./base.component.scss'],
})
export class BaseComponent implements OnInit, OnDestroy {
  currentLocation$: Observable<string>;
  currentPage: number = 1;
  bibliographyUrl: string;

  /** Desktop sidebar tabs. Nearby is the default; `?tab=ask` opens Ask Katatagan. */
  tabs: { id: SidebarTab; label: string; beta?: boolean }[] = [
    { id: 'ask', label: 'Ask Katatagan', beta: true },
    { id: 'nearby', label: 'Nearby' },
    { id: 'about', label: 'About' },
  ];
  activeTab: SidebarTab = 'nearby';
  private routeSub?: Subscription;
  private placeSub?: Subscription;
  private askedSub?: Subscription;

  constructor(
    private kyhService: KyhService,
    private katataganService: KatataganService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.currentLocation$ = this.kyhService.currentLocation$;
    // Get the absolute URL for the route
    this.bibliographyUrl = this.router.serializeUrl(
      this.router.createUrlTree(['/bibliography'])
    );

    this.routeSub = this.route.queryParamMap.subscribe((params) => {
      const tab = params.get('tab');
      if (this.tabs.some((t) => t.id === tab)) {
        this.activeTab = tab as SidebarTab;
      }
    });

    this.trackPlaceChanges();

    // A question asked elsewhere on the page, such as from the map's Ask
    // popover, gets its answer in the Ask tab.
    this.askedSub = this.katataganService.asked$.subscribe(() => {
      this.activeTab = 'ask';
    });
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    this.placeSub?.unsubscribe();
    this.askedSub?.unsubscribe();
  }

  /**
   * Tells the Ask Katatagan conversation where the pin is, so a move adds a
   * divider there. A search or a pin drop sets the place name and the pin in
   * separate steps, so those steps are joined into one move first.
   *
   * The pin's unnamed starting place is not a move: after a reload, a saved
   * conversation would otherwise get a divider no one asked for.
   */
  private trackPlaceChanges(): void {
    this.placeSub = combineLatest([
      this.kyhService.center$,
      this.kyhService.currentLocation$,
    ])
      .pipe(
        debounceTime(0),
        map(([{ lat, lng }, label]) => ({
          lat,
          lng,
          label: label || undefined,
        })),
        skipWhile(
          (place) => !place.label && samePlace(place, PH_DEFAULT_CENTER)
        ),
        distinctUntilChanged(
          (a, b) => a.lat === b.lat && a.lng === b.lng && a.label === b.label
        )
      )
      .subscribe((place) => this.katataganService.changePlace(place));
  }

  selectTab(tab: SidebarTab): void {
    this.activeTab = tab;
  }

  /** Left and right arrows move between tabs, as screen reader users expect. */
  onTabKeydown(event: KeyboardEvent): void {
    const step =
      event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) {
      return;
    }

    event.preventDefault();
    const index = this.tabs.findIndex((t) => t.id === this.activeTab);
    const next =
      this.tabs[(index + step + this.tabs.length) % this.tabs.length];
    this.activeTab = next.id;
    document.getElementById(`kyh-tab-${next.id}`)?.focus();
  }

  selectPlace(selectedPlace) {
    this.kyhService.setCurrentLocation(
      selectedPlace.text ||
        selectedPlace.place_name ||
        selectedPlace.properties?.name || // display on search results
        selectedPlace.properties?.full_address
    );

    // Handle both Geocoding API (.center) and Searchbox API (.geometry.coordinates)
    const coords = selectedPlace.center || selectedPlace.geometry?.coordinates;

    if (!coords) {
      console.error('No coordinates found in selected place:', selectedPlace);
      return;
    }

    const [lng, lat] = coords;
    this.kyhService.setCenter({ lat, lng });
    this.kyhService.setCurrentCoords({ lat, lng });
  }

  changePage() {
    if (this.currentPage == 1) {
      this.currentPage = 2;
    } else {
      this.currentPage = 1;
    }
  }
}
