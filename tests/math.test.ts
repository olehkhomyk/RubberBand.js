import { describe, expect, it } from "vitest";
import { pitchScaleToSemitones, semitonesToPitchScale } from "../src/core/math.js";
import { RubberBandValidationError } from "../src/errors.js";

describe("pitch conversion", () => {
  it("converts octaves and round-trips", () => {
    expect(semitonesToPitchScale(12)).toBe(2);
    expect(semitonesToPitchScale(-12)).toBe(0.5);
    expect(pitchScaleToSemitones(2)).toBe(12);
    expect(pitchScaleToSemitones(semitonesToPitchScale(3))).toBeCloseTo(3, 12);
  });

  it("rejects invalid values", () => {
    expect(() => semitonesToPitchScale(Number.NaN)).toThrow(RubberBandValidationError);
    expect(() => pitchScaleToSemitones(0)).toThrow(RubberBandValidationError);
  });
});
