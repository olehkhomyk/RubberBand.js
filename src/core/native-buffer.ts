import { RubberBandProcessingError } from "../errors.js";
import type { EmscriptenModule } from "../wasm/rubberband-wasm.js";

/** Owns one planar PCM allocation and its native channel-pointer table. */
export class NativePlanarBuffer {
  readonly dataPointer: number;
  readonly channelPointers: number;
  private freed = false;

  constructor(
    private readonly module: EmscriptenModule,
    readonly channels: number,
    readonly capacity: number
  ) {
    const sampleBytes = channels * capacity * Float32Array.BYTES_PER_ELEMENT;
    this.dataPointer = module._malloc(sampleBytes);
    this.channelPointers = module._malloc(channels * Uint32Array.BYTES_PER_ELEMENT);
    if (!this.dataPointer || !this.channelPointers) {
      if (this.dataPointer) module._free(this.dataPointer);
      if (this.channelPointers) module._free(this.channelPointers);
      throw new RubberBandProcessingError("WebAssembly memory allocation failed");
    }
    this.refreshPointers();
  }

  write(input: readonly Float32Array[], sourceOffset: number, frames: number): void {
    this.assertLive();
    if (frames > this.capacity) throw new RubberBandProcessingError("native input block exceeds allocated capacity");
    this.refreshPointers();
    const heap = this.module.HEAPF32;
    for (let channel = 0; channel < this.channels; channel += 1) {
      const source = input[channel];
      if (!source) throw new RubberBandProcessingError(`missing channel ${channel}`);
      heap.set(source.subarray(sourceOffset, sourceOffset + frames), this.sampleIndex(channel));
    }
  }

  writeSilence(frames: number): void {
    this.assertLive();
    if (frames > this.capacity) throw new RubberBandProcessingError("silence block exceeds allocated capacity");
    this.refreshPointers();
    for (let channel = 0; channel < this.channels; channel += 1) {
      this.module.HEAPF32.fill(0, this.sampleIndex(channel), this.sampleIndex(channel) + frames);
    }
  }

  read(frames: number): Float32Array[] {
    this.assertLive();
    if (frames > this.capacity) throw new RubberBandProcessingError("native output block exceeds allocated capacity");
    this.refreshPointers();
    return Array.from({ length: this.channels }, (_, channel) => {
      const start = this.sampleIndex(channel);
      return this.module.HEAPF32.slice(start, start + frames);
    });
  }

  dispose(): void {
    if (this.freed) return;
    this.freed = true;
    this.module._free(this.channelPointers);
    this.module._free(this.dataPointer);
  }

  private sampleIndex(channel: number): number {
    return (this.dataPointer >>> 2) + channel * this.capacity;
  }

  private refreshPointers(): void {
    const base = this.channelPointers >>> 2;
    for (let channel = 0; channel < this.channels; channel += 1) {
      this.module.HEAPU32[base + channel] = this.dataPointer + channel * this.capacity * Float32Array.BYTES_PER_ELEMENT;
    }
  }

  private assertLive(): void {
    if (this.freed) throw new RubberBandProcessingError("native buffer is already disposed");
  }
}
