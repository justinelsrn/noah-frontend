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
    // Mock API for now. Requests under /mock-api/katatagan/ are answered in
    // the browser by KatataganMockInterceptor. Put the real URL here later.
    askUrl: '/mock-api/katatagan/ask',
  },
};
