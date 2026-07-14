import { RubberBandValidationError } from "../errors.js";
import { semitonesToPitchScale } from "./math.js";
import type { AudioData, ProcessOptions, StreamProcessorOptions } from "../types.js";

export const DEFAULT_CHUNK_SIZE = 4096;

function positiveFinite(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RubberBandValidationError(`${name} must be a positive finite number`);
  }
}

export function validateSampleRate(sampleRate: number): void {
  if (!Number.isInteger(sampleRate) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new RubberBandValidationError("sampleRate must be an integer between 8000 and 192000 Hz");
  }
}

export function validateChannelCount(channels: number): void {
  if (!Number.isInteger(channels) || channels < 1 || channels > 32) {
    throw new RubberBandValidationError("channel count must be an integer between 1 and 32");
  }
}

export function validateAudioData(data: AudioData): number {
  validateSampleRate(data.sampleRate);
  validateChannelCount(data.channels.length);
  const length = data.channels[0]?.length ?? 0;
  if (length === 0) throw new RubberBandValidationError("audio input must contain at least one frame");
  for (const [index, channel] of data.channels.entries()) {
    if (!(channel instanceof Float32Array)) {
      throw new RubberBandValidationError(`channel ${index} must be a Float32Array`);
    }
    if (channel.length !== length) {
      throw new RubberBandValidationError("all channels must contain the same number of frames");
    }
  }
  return length;
}

export function resolvePitch(options: { pitchScale?: number; pitchSemitones?: number }): number {
  if (options.pitchScale !== undefined && options.pitchSemitones !== undefined) {
    throw new RubberBandValidationError("pitchScale and pitchSemitones are mutually exclusive");
  }
  const scale = options.pitchSemitones === undefined
    ? options.pitchScale ?? 1
    : semitonesToPitchScale(options.pitchSemitones);
  positiveFinite("pitchScale", scale);
  if (scale < 0.125 || scale > 8) {
    throw new RubberBandValidationError("pitchScale must be between 0.125 and 8 (±36 semitones)");
  }
  return scale;
}

export function validateChunkSize(chunkSize: number): void {
  if (!Number.isInteger(chunkSize) || chunkSize < 128 || chunkSize > 1_048_576) {
    throw new RubberBandValidationError("chunkSize must be an integer between 128 and 1048576 frames");
  }
}

export function validateProcessOptions(options: ProcessOptions): { frames: number; timeRatio: number; pitchScale: number; chunkSize: number } {
  const frames = validateAudioData(options);
  const timeRatio = options.timeRatio ?? 1;
  positiveFinite("timeRatio", timeRatio);
  if (timeRatio < 0.02 || timeRatio > 50) {
    throw new RubberBandValidationError("timeRatio must be between 0.02 and 50");
  }
  const chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
  validateChunkSize(chunkSize);
  return { frames, timeRatio, pitchScale: resolvePitch(options), chunkSize };
}

export function validateStreamOptions(options: StreamProcessorOptions): { timeRatio: number; pitchScale: number; maxBlockSize: number } {
  validateSampleRate(options.sampleRate);
  validateChannelCount(options.channels);
  const timeRatio = options.timeRatio ?? 1;
  positiveFinite("timeRatio", timeRatio);
  const maxBlockSize = options.maxBlockSize ?? DEFAULT_CHUNK_SIZE;
  validateChunkSize(maxBlockSize);
  return { timeRatio, pitchScale: resolvePitch(options), maxBlockSize };
}
