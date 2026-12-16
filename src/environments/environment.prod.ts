export const environment = {
  production: true,
  mapbox: {
    accessToken: 'pk.eyJ1IjoidXByaS1ub2FoIiwiYSI6ImNsZXc1am1hbzBkZ3Yzc280dHVrdHFpZ2MifQ.J13CArZfpEsGLzxXGOJQ7w',
    styles: {
      terrain: 'mapbox://styles/upri-noah/ckupb1t4ybxq517s530madpso',
      satellite: 'mapbox://styles/upri-noah/ckupb79jmahqr17loikd0hcwi',
      standard: 'mapbox://styles/upri-noah/cmunmmxmg001101r7apoj9nap',
    },
  },
  gaTag: 'G-2LP2ZPT4BG',
  katatagan: {
    // The Katatagan chat API, up to and including /api/v1, such as
    // 'https://<katatagan-host>/api/v1'. Its operator must add this site's
    // origin to KATATAGAN_CORS_ORIGINS. Until it is hosted, the mock answers.
    apiUrl: 'https://katatagan-backend.onrender.com/api/v1',
    // true answers questions in the browser with sample replies
    // (KatataganMockInterceptor). Set it to false once apiUrl is real.
    useMock: false,
    // true lets the API write AI summaries (when its server has an LLM
    // configured); false asks for quoted (extractive) answers only.
    useLlm: true,
    // NOAH's barangay tileset, which gives the PSGC code of a map point.
    barangays: { tileset: 'upri-noah.ph_brgy_tls', layer: 'ph_brgy_pop' },
  },
};
