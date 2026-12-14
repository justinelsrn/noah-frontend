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
    // The Katatagan chat API (prototype_noah_rag), up to and including /api/v1.
    // In development, ng serve proxies /katatagan-api to the API on
    // http://localhost:8790 (see proxy.conf.json), so no CORS setup is needed.
    apiUrl: '/katatagan-api',
    // true answers questions in the browser with sample replies
    // (KatataganMockInterceptor), for working without the API running.
    useMock: false,
    // true lets the API write AI summaries (when its server has an LLM
    // configured); false asks for quoted (extractive) answers only.
    useLlm: true,
    // NOAH's barangay tileset, which gives the PSGC code of a map point.
    barangays: { tileset: 'upri-noah.ph_brgy_tls', layer: 'ph_brgy_pop' },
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
