import { Injectable } from '@angular/core';
import { FeatureCollection } from 'geojson';
import { GoogleAnalyticsService } from 'ngx-google-analytics';
import { Observable, Subject } from 'rxjs';
import {
  distinctUntilChanged,
  map,
  shareReplay,
  switchMap,
} from 'rxjs/operators';
import {
  HazardType,
  KyhStore,
  ExposureLevel,
  HazardExposureLevel,
} from '../store/kyh.store';
import { HazardsService } from './hazards.service';

@Injectable({
  providedIn: 'root',
})
export class KyhService {
  criticalFacilities$: Observable<FeatureCollection>;
  private levelsByPoint = new Map<string, HazardExposureLevel>();

  constructor(
    private gaService: GoogleAnalyticsService,
    private kyhStore: KyhStore,
    private hazardsService: HazardsService
  ) {}

  keyBoard: Subject<any> = new Subject<any>();
  sendMessage(message: any) {
    this.keyBoard.next(message);
  }

  get center$(): Observable<{ lng: number; lat: number }> {
    return this.kyhStore.state$.pipe(
      map((state) => state.center),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      shareReplay(1)
    );
  }

  /** The pin. It drives the hazard levels; `currentCoords` only moves the map. */
  get center(): { lng: number; lat: number } {
    return this.kyhStore.state.center;
  }

  /** The hazard levels last loaded for a point, if any. */
  levelsAt(point: {
    lat: number;
    lng: number;
  }): HazardExposureLevel | undefined {
    return this.levelsByPoint.get(this._pointKey(point));
  }

  getCriticalFacilities$(): Observable<FeatureCollection> {
    return this.center$.pipe(
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      switchMap((coords) => this.hazardsService.getCriticalFacilities(coords)),
      shareReplay(1)
    );
  }

  getExposureLevel$(hazardType: HazardType): Observable<ExposureLevel> {
    return this.kyhStore.state$.pipe(
      map((state) => {
        switch (hazardType) {
          case 'flood':
            return state.exposureLevels.flood;
          case 'landslide':
            return state.exposureLevels.landslide;
          case 'storm-surge':
            return state.exposureLevels['storm-surge'];
          default:
            throw new Error(`Invalid hazard type ${hazardType}`);
        }
      })
    );
  }

  get currentCoords$(): Observable<{ lng: number; lat: number }> {
    return this.kyhStore.state$.pipe(
      map((state) => state.currentCoords),
      shareReplay(1)
    );
  }

  get currentCoords(): { lng: number; lat: number } {
    return this.kyhStore.state.currentCoords;
  }

  get currentLocation$(): Observable<string> {
    return this.kyhStore.state$.pipe(map((state) => state.currentLocation));
  }

  get isLoading$(): Observable<boolean> {
    return this.kyhStore.state$.pipe(
      map((state) => state.isLoading),
      shareReplay(1)
    );
  }

  get hazardTypes(): HazardType[] {
    return ['flood', 'landslide', 'storm-surge'];
  }

  async assessRisk(): Promise<void> {
    this.kyhStore.patch(
      {
        isLoading: true,
        exposureLevels: {
          flood: 'unavailable',
          landslide: 'unavailable',
          'storm-surge': 'unavailable',
        },
      },
      'loading exposure levels...'
    );

    const payload = {
      coords: this.kyhStore.state.center,
      tilesetName: this._getAllTilesetNames(),
    };

    const exposureLevels = await this.hazardsService
      .assess(payload)
      .toPromise();
    // Keep the levels with the point they were loaded for, so the Ask tab can
    // compare two places after the pin moves.
    this.levelsByPoint.set(this._pointKey(payload.coords), exposureLevels);
    this.kyhStore.patch(
      {
        isLoading: false,
        exposureLevels,
      },
      `updated hazard exposure level for all`
    );
  }

  init() {
    this.assessRisk();
    this.criticalFacilities$ = this.getCriticalFacilities$();
  }

  isHazardShown$(hazardType: HazardType): Observable<boolean> {
    return this.kyhStore.state$.pipe(
      map((state) =>
        state.currentView === 'all' || state.currentView === hazardType
          ? true
          : false
      )
    );
  }

  isHazardLayer(currentHazard: HazardType): boolean {
    return this.hazardTypes.includes(currentHazard);
  }

  setCenter(center: { lat: number; lng: number }) {
    this.kyhStore.patch({ center }, 'update map center');
    this.assessRisk();
  }

  setCurrentCoords(currentCoords: { lat: number; lng: number }) {
    this.kyhStore.patch({ currentCoords });
  }

  setCurrentLocation(currentLocation: string): void {
    this.kyhStore.patch({ currentLocation }, 'update current location');
    this.gaService.event('change_location', 'know_your_hazards');
  }

  setCurrentView(viewedHazard: HazardType | 'all'): void {
    this.kyhStore.patch(
      { currentView: viewedHazard },
      `set current view to ${viewedHazard}`
    );
  }

  private _getAllTilesetNames(): string {
    const tilesetNames = {
      // The SRTM tileset is part of the 100-year flood hazard. Its `Var`
      // property (1-3) is read by `_getFloodExposure`, so it also contributes
      // to the flood risk level computed for the selected location.
      flood:
        'upri-noah.ph_fh_100yr_tls,upri-noah.ph_fh_nodata1_tls,upri-noah.ph_fh_srtm_tls',
      landslide: 'upri-noah.ph_lh_lh1_tls,upri-noah.ph_lh_lh2_tls',
      'storm-surge': 'upri-noah.ph_ssh_ssa4_tls',
    };

    return `${tilesetNames['flood']},${tilesetNames['landslide']},${tilesetNames['storm-surge']}`;
  }

  /** The same key for two points less than about 10 cm apart. */
  private _pointKey({ lat, lng }: { lat: number; lng: number }): string {
    return `${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
}
