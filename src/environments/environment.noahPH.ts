export const environment = {
  production: true,
  mapbox: {
    accessToken:
      'pk.eyJ1IjoidXByaS1ub2FoIiwiYSI6ImNrcmExaDdydzRldWYyb21udmw1ejY3ZDYifQ.cs3Ahz2S6fERoI1BAwFO9g',
    styles: {
      terrain: 'mapbox://styles/upri-noah/ckvnsepq51slc14p1wgy7849a',
      satellite: 'mapbox://styles/upri-noah/ckvnso6nd35v514nlx9ib9v9t',
    },
  },
  gaTag: 'G-589EMLLFCY',
  katatagan: {
    // The Katatagan chat API, up to and including /api/v1, such as
    // 'https://<katatagan-host>/api/v1'. Its operator must add this site's
    // origin to KATATAGAN_CORS_ORIGINS. Until it is hosted, the mock answers.
    apiUrl: '/katatagan-api',
    // true answers questions in the browser with sample replies
    // (KatataganMockInterceptor). Set it to false once apiUrl is real.
    useMock: true,
    // true lets the API write AI summaries (when its server has an LLM
    // configured); false asks for quoted (extractive) answers only.
    useLlm: true,
    // NOAH's barangay tileset, which gives the PSGC code of a map point.
    barangays: { tileset: 'upri-noah.ph_brgy_tls', layer: 'ph_brgy_pop' },
  },
};
