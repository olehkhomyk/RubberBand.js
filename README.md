# rubber-band-js

Strict TypeScript bindings for the official Rubber Band C++ time-stretching
and pitch-shifting library, compiled to WebAssembly. It processes planar PCM
sample arrays locally in modern browsers; consumers never handle pointers or
Emscripten memory.

> **Licence:** the bundled Rubber Band WebAssembly is GPL-2.0-or-later.
> Closed-source distribution generally requires a commercial Rubber Band
> licence. Read [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) before
> shipping a product.

## Install

```sh
npm install rubber-band-js
```

The package includes its own TypeScript declarations and precompiled `.wasm`.
Users do not install Emscripten, C++, or `@types/rubber-band-js`.

## PCM processing

```ts
import { createRubberBand } from "rubber-band-js";

const rubberBand = await createRubberBand();

const result = await rubberBand.process({
  sampleRate: 44_100,
  channels: [left, right], // non-interleaved Float32Array channels
  timeRatio: 1.2,          // 20% longer/slower
  pitchSemitones: -2,
  quality: "high",
});

rubberBand.dispose();
```

`timeRatio` is output duration divided by input duration. `pitchScale: 1` is
unchanged, `2` is one octave up, and `0.5` is one octave down. Do not provide
`pitchScale` and `pitchSemitones` together.

## AudioBuffer helper

```ts
import { processAudioBuffer } from "rubber-band-js/browser";

const output = await processAudioBuffer(audioContext, inputBuffer, {
  timeRatio: 1.15,
  pitchSemitones: -2,
  quality: "high",
});
```

The browser entry point also exports `audioBufferToAudioData` and
`audioDataToAudioBuffer`.

## Web Worker

```ts
import { RubberBandWorkerClient } from "rubber-band-js/worker";

const worker = await RubberBandWorkerClient.create();
const result = await worker.process({
  sampleRate: 48_000,
  channels,
  timeRatio: 0.9,
  pitchScale: 1,
  quality: "balanced",
});
worker.dispose();
```

The client copies inputs before transferring them, so caller-owned arrays are
not detached. Requests are safe to issue concurrently; the worker processes
them sequentially.

## Streaming

```ts
const engine = await createRubberBand();
const stream = await engine.createStreamProcessor({
  sampleRate: 48_000,
  channels: 2,
  quality: "balanced",
  maxBlockSize: 4096,
});

const availableNow = stream.process([leftBlock, rightBlock]);
const tail = stream.flush();
stream.dispose();
engine.dispose();
```

Streaming uses `RubberBandStretcher` realtime mode, adds the upstream-required
start padding, and removes the reported start delay. A call may return an
empty block because Rubber Band buffers input. `flush()` ends the stream;
call `reset()` before reuse. This is a block-streaming API, not a claim of
hard realtime or an AudioWorklet implementation.

## Quality presets

| Preset | Mapping | Use |
| --- | --- | --- |
| `fast` | R2, high-speed pitch | Low CPU, percussive or preview use |
| `balanced` | R2, high-quality pitch | General default |
| `high` | R3, channels together, consistent pitch | Vocals and complex mixes; much more CPU |

Named `advanced` options can override the engine, window, transient,
detector, phase, formant, pitch, and channel settings. R2-only settings have
no effect under R3, matching Rubber Band itself.

## WASM loading

By default the module resolves `rubberband-wasm.wasm` relative to its emitted
ES module, which works under Vite/Rollup/Webpack asset handling and nested base
paths. A CDN or custom deployment can override it:

```ts
await createRubberBand({
  wasmUrl: new URL("https://cdn.example.com/rubberband-wasm.wasm"),
});
```

The server should send `.wasm` as `application/wasm`. The build is single-
threaded and does not require cross-origin isolation.

## Scope and limitations

This package transforms decoded PCM. It does not decode MP3/AAC, encode
WAV/MP3, play audio, render UI, upload files, or provide a backend. Use Web
Audio for decoding/playback and a separate encoder for export.

- Supported sample rates: 8–192 kHz; 44.1/48 kHz are recommended upstream.
- Up to 32 channels are accepted by the wrapper.
- Offline processing performs Rubber Band's required study and process passes.
- Web Worker processing is provided; AudioWorklet is intentionally not shipped
  until its realtime allocation and loading behaviour can be verified.
- Call `dispose()` for stream/native resources. Top-level `dispose()` prevents
  future operations; per-process native objects are always released in
  `finally` blocks.

## Development

Pinned inputs:

- Rubber Band 4.0.0, commit `1d95888bec3ae0a17c0c4af791810d5a63f6bc35`
- Emscripten 6.0.2 for the checked build environment
- Node.js 20+

```sh
npm install
npm run build:native
npm run build:ts
npm test
npm run pack:check
```

The npm tarball includes `dist`, licence files, the pinned corresponding
Rubber Band source, and the native build script for GPL compliance. Consumers
still receive prebuilt WASM and need no native toolchain.
