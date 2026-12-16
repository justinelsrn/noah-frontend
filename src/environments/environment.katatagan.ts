// The Katatagan demo site: the hosted Katatagan API with NOAH's development
// Mapbox token and analytics tag. Build it with `npm run build-katatagan`.
export const environment = {
  production: true,
  mapbox: {
    accessToken:
      'pk.eyJ1IjoidXByaS1ub2FoIiwiYSI6ImNsZXc1am1hbzBkZ3Yzc280dHVrdHFpZ2MifQ.J13CArZfpEsGLzxXGOJQ7w',
    styles: {
      terrain: 'mapbox://styles/upri-noah/ckupb1t4ybxq517s530madpso',
      satellite: 'mapbox://styles/upri-noah/ckupb79jmahqr17loikd0hcwi',
      standard: 'mapbox://styles/upri-noah/cmunmmxmg001101r7apoj9nap',
    },
  },
  gaTag: 'G-XXQTRHXBW3',
  katatagan: {
    // The hosted Katatagan chat API, up to and including /api/v1. This site's
    // origin must be listed in KATATAGAN_CORS_ORIGINS on its server.
    apiUrl: 'https://katatagan-backend.onrender.com/api/v1',
    // true answers questions in the browser with sample replies
    // (KatataganMockInterceptor).
    useMock: false,
    // true lets the API write AI summaries (when its server has an LLM
    // configured); false asks for quoted (extractive) answers only.
    useLlm: true,
    // NOAH's barangay tileset, which gives the PSGC code of a map point.
    barangays: { tileset: 'upri-noah.ph_brgy_tls', layer: 'ph_brgy_pop' },
  },
};
