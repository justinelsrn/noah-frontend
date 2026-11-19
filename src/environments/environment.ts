// This file can be replaced during build by using the `fileReplacements` array.
// `ng build --prod` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  mapbox: {
    accessToken:
      'pk.eyJ1IjoidXByaS1ub2FoIiwiYSI6ImNsZXc1am1hbzBkZ3Yzc280dHVrdHFpZ2MifQ.J13CArZfpEsGLzxXGOJQ7w',
    styles: {
      terrain: 'mapbox://styles/upri-noah/ckvnsepq51slc14p1wgy7849a',
      satellite: 'mapbox://styles/upri-noah/ckvnso6nd35v514nlx9ib9v9t',
      standard: 'mapbox://styles/upri-noah/cmunmmxmg001101r7apoj9nap',
    },
  },
  gaTag: 'G-XXQTRHXBW3',
  katatagan: {
    // Mock API for now. Requests under /mock-api/katatagan/ are answered in
    // the browser by KatataganMockInterceptor. Put the real URL here later.
    askUrl: '/mock-api/katatagan/ask',
  },
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/dist/zone-error';  // Included with Angular CLI.
