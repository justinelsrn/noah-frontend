import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { PsgcService, toPsgc10 } from './psgc.service';

describe('PsgcService', () => {
  let service: PsgcService;
  let httpMock: HttpTestingController;
  const isTilequery = (req: { url: string }) =>
    req.url.includes('/tilequery/121.0687,14.6551.json');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PsgcService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it("turns the tileset's 9-digit codes into 10-digit PSGC codes", () => {
    // NCR cities, checked against the PSA PSGC of 30 September 2026.
    expect(toPsgc10('PH137503010')).toBe('1380900010'); // San Jose, Navotas
    expect(toPsgc10('PH137404080')).toBe('1381300080'); // Pasong Tamo, QC
    expect(toPsgc10('PH137602002')).toBe('1380300002'); // Bel-Air, Makati
    expect(toPsgc10('PH137606007')).toBe('1381701007'); // Santa Ana, Pateros
    expect(toPsgc10('PH133901093')).toBe('1380601093'); // Barangay 93, Tondo
    expect(toPsgc10('PH133910036')).toBe('1380610036'); // Barangay 721, Malate
    // Outside NCR the province code gains a leading zero.
    expect(toPsgc10('PH031416011')).toBe('0301416011'); // San Jose, Paombong
  });

  it('keeps 10-digit codes and rejects anything else', () => {
    expect(toPsgc10('1380900000')).toBe('1380900000');
    expect(toPsgc10('Navotas')).toBeNull();
    expect(toPsgc10('')).toBeNull();
    expect(toPsgc10(undefined)).toBeNull();
  });

  it('finds the barangay at a point, and asks only once for it', () => {
    const codes: (string | null)[] = [];
    service.fromPoint(14.6551, 121.0687).subscribe((c) => codes.push(c));

    httpMock
      .expectOne(isTilequery)
      .flush({ features: [{ properties: { PSGC: 'PH137404034' } }] });
    service.fromPoint(14.6551, 121.0687).subscribe((c) => codes.push(c));

    expect(codes).toEqual(['1381300034', '1381300034']);
  });

  it('gives null for a point in no barangay', () => {
    let code: string | null | undefined;
    service.fromPoint(14.6551, 121.0687).subscribe((c) => (code = c));

    httpMock.expectOne(isTilequery).flush({ features: [] });

    expect(code).toBeNull();
  });

  it('asks again after a failed lookup', () => {
    service.fromPoint(14.6551, 121.0687).subscribe({ error: () => undefined });
    httpMock
      .expectOne(isTilequery)
      .flush('down', { status: 500, statusText: 'Error' });

    service.fromPoint(14.6551, 121.0687).subscribe();
    httpMock.expectOne(isTilequery).flush({ features: [] });
  });
});
