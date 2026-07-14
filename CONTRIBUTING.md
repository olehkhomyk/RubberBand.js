# Contributing

Use Node.js 20 or later and Emscripten 6.0.2. The upstream source is pinned in
`native/VERSION`; do not update it without reviewing API, DSP output, licence,
and reproducibility changes.

```sh
npm install
npm run build
npm test
npm run typecheck
npm run pack:check
```

Keep the public API independent of Emscripten. Raw pointers, heap views, and
generated module types belong only under `src/core` and `src/wasm`.
