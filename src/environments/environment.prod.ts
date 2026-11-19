export const environment = {
  production: true,
  mapbox: {
    accessToken: '',
    styles: {
      terrain: 'mapbox://styles/upri-noah/ckupb1t4ybxq517s530madpso',
      satellite: 'mapbox://styles/upri-noah/ckupb79jmahqr17loikd0hcwi',
      standard: 'mapbox://styles/upri-noah/cmunmmxmg001101r7apoj9nap',
    },
  },
  gaTag: 'G-2LP2ZPT4BG',
  katatagan: {
    // Mock API for now. Requests under /mock-api/katatagan/ are answered in
    // the browser by KatataganMockInterceptor. Put the real URL here later.
    askUrl: '/mock-api/katatagan/ask',
  },
};
