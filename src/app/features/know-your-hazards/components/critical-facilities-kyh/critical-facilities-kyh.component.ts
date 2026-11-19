import { Component, Input, OnInit } from '@angular/core';
import {
  CriticalFacilityFeature,
  MapItem,
} from '@features/know-your-hazards/services/hazards.service';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { Observable, Subject } from 'rxjs';
import { SampleMarker } from '@shared/mocks/critical-facilities';
import { map, takeUntil } from 'rxjs/operators';
import { GoogleAnalyticsService } from 'ngx-google-analytics';

type FacilityFilter = 'all' | MapItem['type'];

@Component({
  standalone: false,
  selector: 'noah-critical-facilities-kyh',
  templateUrl: './critical-facilities-kyh.component.html',
  styleUrls: ['./critical-facilities-kyh.component.scss'],
})
export class CriticalFacilitiesKyhComponent implements OnInit {
  currentLocation$: Observable<String>;
  criticalFacilities = [];
  /** Shows the type filters and the "within 5 km" heading, as in the Nearby tab. */
  @Input() showFilters = false;
  activeFilter: FacilityFilter = 'all';
  filters: { value: FacilityFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'hospital', label: 'Health' },
    { value: 'police-station', label: 'Police' },
    { value: 'fire-station', label: 'Fire' },
    { value: 'school', label: 'Schools' },
  ];
  private _unsub = new Subject();

  constructor(
    private gaService: GoogleAnalyticsService,
    private kyhService: KyhService
  ) {}

  ngOnInit(): void {
    this.currentLocation$ = this.kyhService.currentLocation$;

    this.kyhService.criticalFacilities$
      .pipe(
        takeUntil(this._unsub),
        map((featureCollection) =>
          this._getCriticalFacility(
            featureCollection.features as CriticalFacilityFeature[]
          )
        )
      )
      .subscribe(
        (criticalFacilities) => (this.criticalFacilities = criticalFacilities)
      );
  }

  get shownFacilities() {
    if (!this.showFilters || this.activeFilter === 'all') {
      return this.criticalFacilities;
    }

    return this.criticalFacilities.filter(
      (facility) => facility.type === this.activeFilter
    );
  }

  ngOnDestroy(): void {
    this._unsub.next(null);
    this._unsub.complete();
  }

  focus(marker: SampleMarker, index: number) {
    // index -- how far is it from the top of the list
    this.gaService.event(
      'focus_critical_facility',
      'know_your_hazards',
      marker.type,
      index
    );

    const coords = {
      lat: (<[number, number]>marker.coords)[1],
      lng: (<[number, number]>marker.coords)[0],
    };
    this.kyhService.setCurrentCoords(coords);
  }

  private _getCriticalFacility(
    featureList: CriticalFacilityFeature[]
  ): MapItem[] {
    const getType = (layerName: string) => {
      switch (layerName) {
        case 'fire_station':
          return 'fire-station';
        case 'hospitals':
          return 'hospital';
        case 'police_station':
          return 'police-station';
        case 'schools':
          return 'school';
        default:
          throw new Error('critical facility layer not found!');
      }
    };

    return featureList.map((feature) => ({
      coords: feature.geometry.coordinates,
      name: feature.properties.name,
      type: getType(feature.properties.tilequery.layer),
      distance: feature.properties.tilequery.distance / 1000, // to km
    }));
  }
}
