import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable, throwError } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';

type TilequeryResponse = {
  features?: { properties?: { PSGC?: string } }[];
};

/**
 * The old 9-digit NCR codes (RR PP MM) and their 10-digit codes (RR PPP MM).
 * PSA dropped the NCR districts in 2023, so NCR cities got new codes; the
 * barangay digits stayed the same.
 */
const NCR_CITIES: Record<string, string> = {
  '137401': '1380500', // Mandaluyong
  '137402': '1380700', // Marikina
  '137403': '1381200', // Pasig
  '137404': '1381300', // Quezon City
  '137405': '1381400', // San Juan
  '137501': '1380100', // Caloocan
  '137502': '1380400', // Malabon
  '137503': '1380900', // Navotas
  '137504': '1381600', // Valenzuela
  '137601': '1380200', // Las Piñas
  '137602': '1380300', // Makati
  '137603': '1380800', // Muntinlupa
  '137604': '1381000', // Parañaque
  '137605': '1381100', // Pasay
  '137606': '1381701', // Pateros
  '137607': '1381500', // Taguig
};

/**
 * The 10-digit PSGC code for a barangay code from NOAH's barangay tileset,
 * which has the older 9-digit codes with a "PH" prefix, such as
 * "PH137503010" (San Jose, Navotas) → "1380900010".
 * Returns `null` for anything that is not a PSGC code.
 */
export function toPsgc10(code: string | null | undefined): string | null {
  const digits = (code || '').trim().replace(/^PH/i, '');
  if (/^\d{10}$/.test(digits)) {
    return digits;
  }
  if (!/^\d{9}$/.test(digits)) {
    return null;
  }

  const barangay = digits.slice(6);
  // City of Manila (old 1339): its sub-municipalities keep their numbers.
  if (digits.startsWith('1339')) {
    return `13806${digits.slice(4, 6)}${barangay}`;
  }
  const ncrCity = NCR_CITIES[digits.slice(0, 6)];
  if (ncrCity) {
    return `${ncrCity}${barangay}`;
  }
  // Elsewhere the province code just gains a leading zero: RR PP → RR 0PP.
  return `${digits.slice(0, 2)}0${digits.slice(2)}`;
}

/**
 * Finds the PSGC code of the barangay at a map point, which the Katatagan
 * API needs as the question's `location`.
 */
@Injectable({
  providedIn: 'root',
})
export class PsgcService {
  private cache = new Map<string, Observable<string | null>>();

  constructor(private http: HttpClient) {}

  /**
   * The 10-digit PSGC code of the barangay at the point, or `null` when the
   * point is in no barangay (at sea, or outside the Philippines).
   */
  fromPoint(lat: number, lng: number): Observable<string | null> {
    const key = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const { tileset, layer } = environment.katatagan.barangays;
    const url =
      `https://api.mapbox.com/v4/${tileset}/tilequery/${lng},${lat}.json` +
      `?layers=${layer}&limit=1&access_token=${environment.mapbox.accessToken}`;
    const psgc$ = this.http.get<TilequeryResponse>(url).pipe(
      map((res) => toPsgc10(res?.features?.[0]?.properties?.PSGC)),
      catchError((error) => {
        // Try again next time instead of keeping the failure.
        this.cache.delete(key);
        return throwError(() => error);
      }),
      shareReplay(1)
    );
    this.cache.set(key, psgc$);
    return psgc$;
  }
}
