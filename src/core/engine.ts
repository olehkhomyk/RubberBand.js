import createModule, { type EmscriptenModule } from "../wasm/rubberband-wasm.js";
import {
  RubberBandDisposedError,
  RubberBandInitializationError,
  RubberBandProcessingError,
  RubberBandValidationError,
  RubberBandWasmLoadError
} from "../errors.js";
import type {
  AudioData,
  CreateRubberBandOptions,
  ProcessOptions,
  RubberBand,
  RubberBandStreamProcessor,
  StreamProcessorOptions
} from "../types.js";
import { semitonesToPitchScale } from "./math.js";
import { NativePlanarBuffer } from "./native-buffer.js";
import { makeNativeOptions } from "./options.js";
import { DEFAULT_CHUNK_SIZE, validateChunkSize, validateProcessOptions, validateStreamOptions } from "./validation.js";

const VERSION = "4.0.0";

function concatChunks(chunks: Float32Array[][], channels: number): Float32Array[] {
  const total = chunks.reduce((sum, chunk) => sum + (chunk[0]?.length ?? 0), 0);
  const result = Array.from({ length: channels }, () => new Float32Array(total));
  let offset = 0;
  for (const chunk of chunks) {
    const frames = chunk[0]?.length ?? 0;
    for (let channel = 0; channel < channels; channel += 1) {
      const source = chunk[channel];
      if (source) result[channel]?.set(source, offset);
    }
    offset += frames;
  }
  return result;
}

function assertNativeHandle(handle: number): void {
  if (!handle) throw new RubberBandProcessingError("Rubber Band failed to create a native processor");
}

class RubberBandEngine implements RubberBand {
  private isDisposed = false;

  constructor(
    private readonly module: EmscriptenModule,
    private readonly defaultChunkSize: number
  ) {}

  get disposed(): boolean { return this.isDisposed; }
  get version(): string { return VERSION; }

  async process(options: ProcessOptions): Promise<AudioData> {
    this.assertLive();
    const effectiveOptions = options.chunkSize === undefined
      ? { ...options, chunkSize: this.defaultChunkSize }
      : options;
    const { frames, timeRatio, pitchScale, chunkSize } = validateProcessOptions(effectiveOptions);
    const channels = options.channels.length;
    const nativeOptions = makeNativeOptions(false, options.quality ?? "balanced", options.advanced);
    const handle = this.module._rubberband_new(options.sampleRate, channels, nativeOptions, timeRatio, pitchScale);
    assertNativeHandle(handle);

    const input = new NativePlanarBuffer(this.module, channels, chunkSize);
    const output = new NativePlanarBuffer(this.module, channels, chunkSize);
    const chunks: Float32Array[][] = [];

    try {
      this.module._rubberband_set_expected_input_duration(handle, frames);
      this.module._rubberband_set_max_process_size(handle, chunkSize);

      for (let offset = 0; offset < frames; offset += chunkSize) {
        const count = Math.min(chunkSize, frames - offset);
        input.write(options.channels, offset, count);
        this.module._rubberband_study(handle, input.channelPointers, count, offset + count === frames ? 1 : 0);
      }

      for (let offset = 0; offset < frames; offset += chunkSize) {
        const count = Math.min(chunkSize, frames - offset);
        input.write(options.channels, offset, count);
        this.module._rubberband_process(handle, input.channelPointers, count, offset + count === frames ? 1 : 0);
        this.drain(handle, output, chunks, false);
      }
      this.drain(handle, output, chunks, true);
      return { sampleRate: options.sampleRate, channels: concatChunks(chunks, channels) };
    } catch (error) {
      if (error instanceof RubberBandValidationError || error instanceof RubberBandProcessingError) throw error;
      throw new RubberBandProcessingError("Rubber Band offline processing failed", { cause: error });
    } finally {
      output.dispose();
      input.dispose();
      this.module._rubberband_delete(handle);
    }
  }

  async createStreamProcessor(options: StreamProcessorOptions): Promise<RubberBandStreamProcessor> {
    this.assertLive();
    return new StreamProcessor(this.module, options);
  }

  dispose(): void { this.isDisposed = true; }

  private drain(handle: number, output: NativePlanarBuffer, chunks: Float32Array[][], requireCompletion: boolean): void {
    let idleChecks = 0;
    for (;;) {
      const available = this.module._rubberband_available(handle);
      if (available === -1) return;
      if (available === 0) {
        if (!requireCompletion) return;
        idleChecks += 1;
        if (idleChecks > 10_000) throw new RubberBandProcessingError("native processor did not finish after final input");
        continue;
      }
      idleChecks = 0;
      const count = Math.min(available, output.capacity);
      const retrieved = this.module._rubberband_retrieve(handle, output.channelPointers, count);
      if (retrieved <= 0) throw new RubberBandProcessingError("native processor reported output but retrieved no frames");
      chunks.push(output.read(retrieved));
    }
  }

  private assertLive(): void {
    if (this.isDisposed) throw new RubberBandDisposedError("RubberBand instance is disposed");
  }
}

class StreamProcessor implements RubberBandStreamProcessor {
  private readonly handle: number;
  private readonly input: NativePlanarBuffer;
  private readonly output: NativePlanarBuffer;
  private readonly channelCount: number;
  private startPad: number;
  private dropFrames: number;
  private reportedLatency: number;
  private hasStarted = false;
  private isDisposed = false;
  private flushed = false;

  constructor(private readonly module: EmscriptenModule, options: StreamProcessorOptions) {
    const { timeRatio, pitchScale, maxBlockSize } = validateStreamOptions(options);
    this.channelCount = options.channels;
    this.handle = module._rubberband_new(
      options.sampleRate,
      options.channels,
      makeNativeOptions(true, options.quality ?? "balanced", options.advanced),
      timeRatio,
      pitchScale
    );
    assertNativeHandle(this.handle);
    module._rubberband_set_max_process_size(this.handle, maxBlockSize);
    this.input = new NativePlanarBuffer(module, options.channels, maxBlockSize);
    this.output = new NativePlanarBuffer(module, options.channels, maxBlockSize);
    this.startPad = module._rubberband_get_preferred_start_pad(this.handle);
    this.dropFrames = module._rubberband_get_start_delay(this.handle);
    this.reportedLatency = this.dropFrames;
  }

  get disposed(): boolean { return this.isDisposed; }
  get latencyFrames(): number { this.assertLive(); return this.reportedLatency; }

  process(channels: Float32Array[]): Float32Array[] {
    this.assertUsable();
    if (channels.length !== this.channelCount) throw new RubberBandValidationError(`expected ${this.channelCount} channels`);
    const frames = channels[0]?.length ?? 0;
    if (frames === 0) return Array.from({ length: this.channelCount }, () => new Float32Array());
    if (frames > this.input.capacity) throw new RubberBandValidationError(`stream block cannot exceed ${this.input.capacity} frames`);
    for (const channel of channels) {
      if (!(channel instanceof Float32Array) || channel.length !== frames) {
        throw new RubberBandValidationError("stream channels must be equal-length Float32Array instances");
      }
    }

    const chunks: Float32Array[][] = [];
    this.feedInitialPadding(chunks);
    this.input.write(channels, 0, frames);
    this.module._rubberband_process(this.handle, this.input.channelPointers, frames, 0);
    this.drain(chunks, false);
    return concatChunks(chunks, this.channelCount);
  }

  flush(): Float32Array[] {
    this.assertUsable();
    const chunks: Float32Array[][] = [];
    this.feedInitialPadding(chunks);
    this.module._rubberband_process(this.handle, this.input.channelPointers, 0, 1);
    this.drain(chunks, true);
    this.flushed = true;
    return concatChunks(chunks, this.channelCount);
  }

  setTimeRatio(value: number): void {
    this.assertUsable();
    if (!Number.isFinite(value) || value <= 0) throw new RubberBandValidationError("timeRatio must be positive and finite");
    this.module._rubberband_set_time_ratio(this.handle, value);
    this.refreshStartCompensation();
  }

  setPitchScale(value: number): void {
    this.assertUsable();
    if (!Number.isFinite(value) || value <= 0) throw new RubberBandValidationError("pitchScale must be positive and finite");
    this.module._rubberband_set_pitch_scale(this.handle, value);
    this.refreshStartCompensation();
  }

  setPitchSemitones(value: number): void { this.setPitchScale(semitonesToPitchScale(value)); }

  reset(): void {
    this.assertLive();
    this.module._rubberband_reset(this.handle);
    this.startPad = this.module._rubberband_get_preferred_start_pad(this.handle);
    this.dropFrames = this.module._rubberband_get_start_delay(this.handle);
    this.reportedLatency = this.dropFrames;
    this.hasStarted = false;
    this.flushed = false;
  }

  dispose(): void {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.output.dispose();
    this.input.dispose();
    this.module._rubberband_delete(this.handle);
  }

  private feedInitialPadding(chunks: Float32Array[][]): void {
    this.hasStarted = true;
    while (this.startPad > 0) {
      const count = Math.min(this.startPad, this.input.capacity);
      this.input.writeSilence(count);
      this.module._rubberband_process(this.handle, this.input.channelPointers, count, 0);
      this.startPad -= count;
      this.drain(chunks, false);
    }
  }

  private refreshStartCompensation(): void {
    if (this.hasStarted) return;
    this.startPad = this.module._rubberband_get_preferred_start_pad(this.handle);
    this.dropFrames = this.module._rubberband_get_start_delay(this.handle);
    this.reportedLatency = this.dropFrames;
  }

  private drain(chunks: Float32Array[][], untilComplete: boolean): void {
    let idleChecks = 0;
    for (;;) {
      const available = this.module._rubberband_available(this.handle);
      if (available === -1 || (!untilComplete && available === 0)) return;
      if (available === 0) {
        idleChecks += 1;
        if (idleChecks > 10_000) throw new RubberBandProcessingError("stream processor did not finish after flush");
        continue;
      }
      const count = Math.min(available, this.output.capacity);
      const retrieved = this.module._rubberband_retrieve(this.handle, this.output.channelPointers, count);
      if (retrieved <= 0) throw new RubberBandProcessingError("stream retrieve returned no frames");
      const block = this.output.read(retrieved);
      if (this.dropFrames >= retrieved) {
        this.dropFrames -= retrieved;
      } else {
        const offset = this.dropFrames;
        this.dropFrames = 0;
        chunks.push(block.map((channel) => channel.slice(offset)));
      }
    }
  }

  private assertLive(): void {
    if (this.isDisposed) throw new RubberBandDisposedError("stream processor is disposed");
  }

  private assertUsable(): void {
    this.assertLive();
    if (this.flushed) throw new RubberBandDisposedError("stream processor is flushed; call reset() before reusing it");
  }
}

/** Loads the bundled WebAssembly module and creates a safe Rubber Band wrapper. */
export async function createRubberBand(options: CreateRubberBandOptions = {}): Promise<RubberBand> {
  const chunkSize = options.processingChunkSize ?? DEFAULT_CHUNK_SIZE;
  validateChunkSize(chunkSize);
  const defaultWasmUrl = new URL("../wasm/rubberband-wasm.wasm", import.meta.url).href;
  try {
    const module = await createModule({
      locateFile(path) {
        if (!path.endsWith(".wasm")) return options.locateFile?.(path) ?? path;
        return options.wasmUrl?.toString() ?? options.locateFile?.(path) ?? defaultWasmUrl;
      }
    });
    if (!module || typeof module._rubberband_new !== "function") {
      throw new RubberBandInitializationError("loaded module does not expose the Rubber Band API");
    }
    return new RubberBandEngine(module, chunkSize);
  } catch (error) {
    if (error instanceof RubberBandInitializationError) throw error;
    throw new RubberBandWasmLoadError("Unable to load rubberband-wasm.wasm", { cause: error });
  }
}
