import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRubberBand } from "../src/core/engine.js";
import type { RubberBand } from "../src/types.js";

function sine(frequency: number, seconds: number, sampleRate: number): Float32Array {
  return Float32Array.from(
    { length: Math.floor(seconds * sampleRate) },
    (_, frame) => 0.25 * Math.sin(2 * Math.PI * frequency * frame / sampleRate)
  );
}

describe("real WebAssembly processing", () => {
  let engine: RubberBand;

  beforeAll(async () => { engine = await createRubberBand(); }, 30_000);
  afterAll(() => engine.dispose());

  it("stretches mono PCM and emits finite samples", async () => {
    const input = sine(440, 0.1, 44_100);
    const result = await engine.process({
      sampleRate: 44_100,
      channels: [input],
      timeRatio: 1.5,
      quality: "fast"
    });
    const output = result.channels[0];
    expect(output).toBeDefined();
    expect(output!.length).toBeGreaterThan(input.length * 1.35);
    expect(output!.length).toBeLessThan(input.length * 1.65);
    expect(output!.every(Number.isFinite)).toBe(true);
  }, 30_000);

  it("preserves channel separation", async () => {
    const left = sine(220, 0.1, 44_100);
    const right = new Float32Array(left.length);
    const result = await engine.process({ sampleRate: 44_100, channels: [left, right], quality: "fast" });
    const outputRight = result.channels[1]!;
    expect(Math.max(...outputRight.map(Math.abs))).toBeLessThan(1e-5);
  }, 30_000);

  it("streams blocks, flushes a tail, and resets", async () => {
    const stream = await engine.createStreamProcessor({
      sampleRate: 44_100,
      channels: 1,
      maxBlockSize: 1024,
      quality: "fast"
    });
    try {
      const latency = stream.latencyFrames;
      const input = sine(330, 0.1, 44_100);
      const chunks: Float32Array[] = [];
      for (let offset = 0; offset < input.length; offset += 1024) {
        const output = stream.process([input.slice(offset, offset + 1024)])[0];
        if (output?.length) chunks.push(output);
      }
      const tail = stream.flush()[0];
      if (tail?.length) chunks.push(tail);
      expect(chunks.reduce((sum, chunk) => sum + chunk.length, 0)).toBeGreaterThan(0);
      expect(stream.latencyFrames).toBe(latency);
      stream.reset();
      expect(() => stream.process([new Float32Array(128)])).not.toThrow();
    } finally {
      stream.dispose();
    }
  }, 30_000);
});
