import { describe, expect, it } from "vitest";
import { validateAudioData, validateProcessOptions } from "../src/core/validation.js";
import { RubberBandValidationError } from "../src/errors.js";

describe("input validation", () => {
  it("accepts equal planar channels", () => {
    expect(validateAudioData({
      sampleRate: 44_100,
      channels: [new Float32Array(8), new Float32Array(8)]
    })).toBe(8);
  });

  it("rejects unequal channels", () => {
    expect(() => validateAudioData({
      sampleRate: 44_100,
      channels: [new Float32Array(8), new Float32Array(7)]
    })).toThrow(RubberBandValidationError);
  });

  it("rejects conflicting pitch options", () => {
    expect(() => validateProcessOptions({
      sampleRate: 44_100,
      channels: [new Float32Array(8)],
      pitchScale: 1,
      pitchSemitones: 0
    })).toThrow(/mutually exclusive/);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejects invalid ratio %s", (timeRatio) => {
    expect(() => validateProcessOptions({
      sampleRate: 44_100,
      channels: [new Float32Array(8)],
      timeRatio
    })).toThrow(RubberBandValidationError);
  });
});
