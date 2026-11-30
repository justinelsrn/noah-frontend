import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { KyhService } from '@features/know-your-hazards/services/kyh.service';
import { WeatherUpdatesService } from '@features/weather-updates/services/weather-updates.service';
import { KatataganService } from '@core/services/katatagan.service';
import { LocationService } from '@core/services/location.service';
import { MapService } from '@core/services/map.service';
@Component({
  standalone: false,
  selector: 'noah-landing-page',
  templateUrl: './landing-page.component.html',
})
export class LandingPageComponent implements OnInit {
  searchTerm: string;
  isDropdownOpen = false;

  /** Shown one at a time under "Try asking" in the search box's Ask list. */
  sampleQuestions: string[] = [
    'Is my location prone to flooding?',
    'What hazards affect this area?',
    'How susceptible is this area to landslides or earthquakes?',
  ];

  /** True while the browser is finding the user's location. */
  locating = false;

  constructor(
    private katataganService: KatataganService,
    private kyhService: KyhService,
    private locationService: LocationService,
    private mapService: MapService,
    private router: Router,
    private title: Title,
    private wuService: WeatherUpdatesService
  ) {}

  ngOnInit(): void {
    this.title.setTitle('NOAH - Nationwide Operational Assessment of Hazards');
  }

  /**
   * Asks Katatagan about the user's current location.
   *
   * It first asks the browser for the location, as "Your Current Location"
   * does in the search box. If the user declines, or the location cannot be
   * found, nothing is asked and the page stays where it is. Otherwise it opens
   * Know Your Hazards at that location, with the question asked in the Ask
   * Katatagan tab.
   */
  async askKatatagan(question: string): Promise<void> {
    if (this.locating) {
      return;
    }

    this.locating = true;
    let location: { lat: number; lng: number; label: string };
    try {
      const coords = await this.locationService.getCurrentLocation();
      const label = await this.mapService.reverseGeocode(
        coords.lat,
        coords.lng
      );
      location = { lat: coords.lat, lng: coords.lng, label };
    } catch (error) {
      console.error({ error });
      // The same message the search box shows for "Your Current Location".
      alert('Unable to find your location');
      return;
    } finally {
      this.locating = false;
    }

    // Point Know Your Hazards at the user's location, as the search box does.
    const { lat, lng, label } = location;
    this.kyhService.setCurrentLocation(label);
    this.kyhService.setCenter({ lat, lng });
    this.kyhService.setCurrentCoords({ lat, lng });

    this.katataganService.send(question, location);
    this.router.navigate(['know-your-hazards'], {
      queryParams: { tab: 'ask' },
    });
  }

  selectPlace(selectedPlace: any) {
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

    this.router.navigate(['know-your-hazards']);
  }
  noahBrowser() {
    const url = 'https://noah.up.edu.ph/noah-studio';
    const userAgent = navigator.userAgent.toLowerCase();
    const isMobile = /iphone|ipad|ipod|android/i.test(userAgent);
    const chromeUrl = `googlechrome://noah.up.edu.ph/noah-studio`;

    if (isMobile) {
      if (userAgent.includes('android')) {
        // Open in Chrome using intent:// without navigating away
        window.open(
          'intent://noah.up.edu.ph/noah-studio#Intent;scheme=https;package=com.android.chrome;end',
          '_blank'
        );
      } else if (userAgent.includes('iphone') || userAgent.includes('ipad')) {
        const browserDefault =
          (window.location.href = `x-safari-https://noah.up.edu.ph/noah-studio`);
        if (!browserDefault) {
          window.open(chromeUrl, '_blank');
        }
      }
    } else {
      // Desktop: Open in a new tab without navigating away
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }
  gotoTop() {
    window.scroll({
      top: 0,
      left: 0,
      behavior: 'smooth',
    });
  }
  weatherUpdate(): void {
    this.wuService.activateRainfall();
  }

  typhoonTrack(): void {
    this.wuService.activateTyphoonTrack();
  }

  temperature(): void {
    this.wuService.activateTemperature();
  }
}
