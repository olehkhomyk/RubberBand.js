/** Non-interleaved PCM audio. Every channel must contain the same number of frames. */
export interface AudioData {
  readonly sampleRate: number;
  readonly channels: Float32Array[];
}

export type QualityPreset = "fast" | "balanced" | "high";
export type Engine = "r2" | "r3";
export type TransientMode = "crisp" | "mixed" | "smooth";
export type DetectorMode = "compound" | "percussive" | "soft";
export type PhaseMode = "laminar" | "independent";
export type WindowMode = "standard" | "short" | "long";

/** Named Rubber Band options. R2-only controls are ignored by R3 as documented upstream. */
export interface AdvancedRubberBandOptions {
  readonly engine?: Engine;
  readonly transients?: TransientMode;
  readonly detector?: DetectorMode;
  readonly phase?: PhaseMode;
  readonly window?: WindowMode;
  readonly smoothing?: boolean;
  readonly formants?: "shifted" | "preserved";
  readonly channels?: "apart" | "together";
  readonly pitch?: "speed" | "quality" | "consistency";
}

export interface ProcessOptions extends AudioData {
  /** Output duration divided by input duration. Greater than one is slower/longer. */
  readonly timeRatio?: number;
  /** Pitch multiplier. Two is one octave up; 0.5 is one octave down. */
  readonly pitchScale?: number;
  /** Friendly alternative to pitchScale. Cannot be specified together with pitchScale. */
  readonly pitchSemitones?: number;
  readonly quality?: QualityPreset;
  readonly advanced?: AdvancedRubberBandOptions;
  readonly chunkSize?: number;
}

export interface StreamProcessorOptions {
  readonly sampleRate: number;
  readonly channels: number;
  readonly timeRatio?: number;
  readonly pitchScale?: number;
  readonly pitchSemitones?: number;
  readonly quality?: QualityPreset;
  readonly advanced?: AdvancedRubberBandOptions;
  readonly maxBlockSize?: number;
}

export interface RubberBandStreamProcessor {
  process(channels: Float32Array[]): Float32Array[];
  flush(): Float32Array[];
  setTimeRatio(value: number): void;
  setPitchScale(value: number): void;
  setPitchSemitones(value: number): void;
  reset(): void;
  dispose(): void;
  readonly latencyFrames: number;
  readonly disposed: boolean;
}

export interface RubberBand {
  process(options: ProcessOptions): Promise<AudioData>;
  createStreamProcessor(options: StreamProcessorOptions): Promise<RubberBandStreamProcessor>;
  dispose(): void;
  readonly disposed: boolean;
  readonly version: string;
}

export interface CreateRubberBandOptions {
  readonly processingChunkSize?: number;
  readonly wasmUrl?: string | URL;
  readonly locateFile?: (path: string) => string;
}
